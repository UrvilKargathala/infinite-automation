import { plural } from "@/lib/utils/plural";
import { notifyAssignee } from "@/lib/api/notifications";
import { NextResponse } from "next/server";
import { sql, withTransaction, HttpError } from "@/lib/db";
import { checkQuoteLink, loadProject, PROJECT_COLUMNS, returnDealStock } from "@/lib/dealStock";
import { ensureArchitect } from "@/lib/architectsDb";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { listStages } from "@/lib/pipelineDb";
import { CANCELLED, stagePhase, stagesCompletedBy } from "@/lib/utils/pipeline";
import { logAction, logActions, diffFields, type LogActionInput } from "@/lib/api/audit";
import { toProject } from "@/lib/inventoryDb";
import { changedByOthers, changedByOthersMessage, OLD_PAGE_MESSAGE } from "@/lib/utils/changes";
import type { Project } from "@/types";

/**
 * Saves the fields sent, and only if they still have the values the user started from (`base`).
 * Cancelling a confirmed record returns its stock, unless it was already installed: then the products are on site.
 */
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = Number(params.id);
  const { base, ...body } = (await req.json()) as Partial<Omit<Project, "id">> & { base?: Partial<Project> };
  const [me, existing, stages] = await Promise.all([
    getCurrentAppUser(),
    sql`SELECT quote_id FROM projects WHERE id = ${id}`,
    body.stage !== undefined ? listStages() : [],
  ]);
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (existing.length === 0) return NextResponse.json({ error: "This CRM record no longer exists" }, { status: 404 });
  if (!base) return NextResponse.json({ error: OLD_PAGE_MESSAGE }, { status: 409 });
  if (body.stage !== undefined && body.stage !== CANCELLED && !stages.some((s) => s.name === body.stage)) {
    return NextResponse.json({ error: `Unknown stage "${body.stage}"` }, { status: 400 });
  }

  let saved;
  try {
    saved = await withTransaction(async (db) => {
      // Lock order: quotes (the linked one and any new one), then project.
      const linkedId = existing[0].quote_id as number | null;
      const quotes = (await db.query(`SELECT id, number, status FROM quotes WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [[linkedId, body.quoteId].filter(Boolean)])).rows;
      const [locked] = (await db.query(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE id = $1 FOR UPDATE`, [id])).rows;
      if (!locked) throw new HttpError(404, "This CRM record no longer exists");
      const current = toProject(locked);
      if (current.quoteId !== linkedId || changedByOthers(base, current, body)) throw new HttpError(409, changedByOthersMessage("record"), true);

      const merged = { ...current, ...body };
      const stageChanged = merged.stage !== current.stage;
      const cancelling = stageChanged && merged.stage === CANCELLED;
      const reviving = stageChanged && current.stage === CANCELLED;
      const linkChanged = merged.quoteId !== current.quoteId || merged.customerId !== current.customerId;
      if (current.confirmedAt && linkChanged) {
        throw new HttpError(409, "This record is confirmed and its stock was taken from the linked quote, so its quote and customer can't be changed.");
      }
      if (merged.quoteId && (linkChanged || reviving)) await checkQuoteLink(db, id, merged.quoteId, linkChanged ? merged.customerId : undefined);

      // Cancelled after installation, now starting again: what was installed stays on site, so the old confirmation is
      // dropped without returning stock. Left in place, un-accepting the quote later would put those units back.
      const restarting = reviving && Boolean(current.confirmedAt) && stagePhase(stages, merged.stage) !== "done";
      if (restarting) await db.query(`DELETE FROM inventory_allocations WHERE project_id = $1`, [id]);

      const [row] = (await db.query(
        `WITH event AS (INSERT INTO project_stage_events (project_id, stage) SELECT $1::int, $9::text WHERE $10::boolean)
         UPDATE projects SET customer_id = $2, customer_name = $3, site_address = $4, assigned = $5, architect = $6, quote_id = $7,
           notes = $8, stage = $9, last_stage_change = CASE WHEN $10::boolean THEN now() ELSE last_stage_change END,
           confirmed_at = CASE WHEN $11::boolean THEN NULL ELSE confirmed_at END
         WHERE id = $1
         RETURNING ${PROJECT_COLUMNS}`,
        [id, merged.customerId, merged.customerName, merged.siteAddress, merged.assigned, merged.architect, merged.quoteId, merged.notes, merged.stage, stageChanged, restarting],
      )).rows;

      let returned = 0;
      let quoteRejected: string | null = null;
      if (cancelling && current.confirmedAt) {
        if (stagePhase(stages, current.stage) === "done") {
          // Already installed: what was taken is on site, so only units still waiting for stock are dropped.
          await db.query(`UPDATE inventory_allocations SET status = 'Released' WHERE project_id = $1 AND status = 'Reserved'`, [id]);
        } else {
          returned = await returnDealStock(db, id, `${current.customerName} cancelled`, me.id);
          const quote = quotes.find((q) => q.id === current.quoteId);
          if (quote?.status === "Accepted") {
            await db.query(`UPDATE quotes SET status = 'Rejected' WHERE id = $1`, [current.quoteId]);
            quoteRejected = quote.number as string;
          }
        }
      }
      return { current, stageChanged, restarting, returned, quoteRejected, updated: cancelling ? await loadProject(db, id) : toProject(row) };
    });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message, conflict: err.conflict }, { status: err.status });
    throw err;
  }
  const { current, stageChanged, restarting, returned, quoteRejected, updated } = saved;
  const entries: LogActionInput[] = [];
  let notify: Promise<void> | undefined;

  {
    if (stageChanged) {
      // Moving forward means the user confirmed the stage(s) left behind were completed (the CRM asks first).
      const completed = stagesCompletedBy(stages, current.stage, updated.stage);
      const confirmed = completed.length ? ` (confirmed completed: ${completed.join(", ")})` : "";
      entries.push({
        module: "Projects",
        action: "stage_change",
        entityType: "project",
        entityId: updated.id,
        entityName: updated.customerName,
        summary: `Moved ${updated.customerName} from ${current.stage} to ${updated.stage}${confirmed}` +
          (returned > 0 ? ` and returned ${plural(returned, "unit")} to stock` : "") +
          (restarting ? " and cleared its confirmation (the installed products stay out of stock)" : ""),
        changes: {
          before: { stage: current.stage },
          after: completed.length ? { stage: updated.stage, completedStages: completed.join(", ") } : { stage: updated.stage },
        },
        actor: me,
      });
    }

    if (quoteRejected && current.quoteId) {
      entries.push({
        module: "Quote",
        action: "status_change",
        entityType: "quote",
        entityId: current.quoteId,
        entityName: quoteRejected,
        summary: `Changed quote ${quoteRejected} status from Accepted to Rejected — ${updated.customerName} was cancelled`,
        changes: { before: { status: "Accepted" }, after: { status: "Rejected" } },
        actor: me,
      });
    }

    const otherBefore = { customerName: current.customerName, siteAddress: current.siteAddress, assigned: current.assigned, architect: current.architect, quoteId: current.quoteId, notes: current.notes };
    const otherAfter = { customerName: updated.customerName, siteAddress: updated.siteAddress, assigned: updated.assigned, architect: updated.architect, quoteId: updated.quoteId, notes: updated.notes };
    const otherChanges = diffFields(otherBefore, otherAfter);
    if (otherChanges) {
      entries.push({
        module: "Projects",
        action: "update",
        entityType: "project",
        entityId: updated.id,
        entityName: updated.customerName,
        summary: `Updated project ${updated.customerName}`,
        changes: otherChanges,
        actor: me,
      });
    }

    const href = `/crm?open=${updated.id}`;
    if (updated.assigned !== current.assigned) {
      notify = notifyAssignee(updated.assigned, me.id, `${me.fullName} assigned you CRM record: ${updated.customerName}`, "#F59E0B", href);
    } else if (stageChanged) {
      notify = notifyAssignee(updated.assigned, me.id, `Moved ${updated.customerName} to ${updated.stage}`, "#1C5FCC", href);
    }
  }

  // Only a newly typed architect joins the directory. Otherwise any save would bring back one that was renamed or deleted.
  const newArchitect = updated.architect !== current.architect ? ensureArchitect(updated.architect, `CRM record ${updated.customerName}`) : undefined;
  await Promise.all([newArchitect, logActions(entries), notify]);

  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const existing = await sql`
    SELECT id, customer_id, customer_name, site_address, assigned, architect, quote_id, notes, stage,
           created_at::text, last_stage_change::text, confirmed_at::text
    FROM projects WHERE id = ${id}
  `;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // A confirmed deal has taken stock. Deleting it would leave that stock gone with no order behind it, so it must be
  // cancelled first, which puts the stock back.
  if (existing[0].confirmed_at && existing[0].stage !== "Cancelled") {
    return NextResponse.json({ error: "This record is confirmed and has taken stock. Cancel it first, then delete." }, { status: 409 });
  }
  await sql`DELETE FROM projects WHERE id = ${id}`;

  {
    const deleted = toProject(existing[0]);
    await logAction({
      module: "Projects",
      action: "delete",
      entityType: "project",
      entityId: deleted.id,
      entityName: deleted.customerName,
      summary: `Deleted project ${deleted.customerName} (${deleted.siteAddress})`,
      changes: { before: { ...deleted } },
      actor: me,
    });
  }

  return NextResponse.json({ ok: true });
}
