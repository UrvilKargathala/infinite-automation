import { NextResponse } from "next/server";
import { sql, withTransaction, HttpError } from "@/lib/db";
import { acceptDeal, announceDeal, returnDealStock } from "@/lib/dealStock";
import { listStages } from "@/lib/pipelineDb";
import { quoteDemand } from "@/lib/utils/inventory";
import { stagePhase } from "@/lib/utils/pipeline";
import { plural } from "@/lib/utils/plural";
import { assembleQuotes, replaceQuoteSections } from "@/lib/quotesDb";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { can } from "@/lib/utils/permissions";
import { logAction, logActions, diffFields, type LogActionInput } from "@/lib/api/audit";
import { notifyQuoteStatus } from "@/lib/api/notifications";
import { calcQuoteTotal, EMPTY_QUOTE_MESSAGE, hasItems } from "@/lib/utils/quote";
import { formatCurrency } from "@/lib/utils/currency";
import type { Quote, Section } from "@/types";

/** Human-readable per-section item add/remove lines, e.g. "Section 1 (Ground Floor): added item Smart Locks x 4". */
function describeSectionChanges(before: Section[], after: Section[]): string[] {
  const lines: string[] = [];
  const beforeByName = new Map(before.map((s) => [s.name, s]));
  const afterByName = new Map(after.map((s) => [s.name, s]));

  after.forEach((sec, i) => {
    const prev = beforeByName.get(sec.name);
    if (!prev) {
      lines.push(`Section ${i + 1} (${sec.name || "Untitled"}): new section with ${plural(sec.items.length, "item")}`);
      return;
    }
    const prevIds = new Set(prev.items.map((it) => it.id));
    const nextIds = new Set(sec.items.map((it) => it.id));
    const added = sec.items.filter((it) => !prevIds.has(it.id));
    const removed = prev.items.filter((it) => !nextIds.has(it.id));
    for (const it of added) lines.push(`Section ${i + 1} (${sec.name || "Untitled"}): added item ${it.name} x ${it.qty}`);
    for (const it of removed) lines.push(`Section ${i + 1} (${sec.name || "Untitled"}): removed item ${it.name} x ${it.qty}`);
  });
  before.forEach((sec) => {
    if (!afterByName.has(sec.name)) lines.push(`Removed section ${sec.name || "Untitled"} (${plural(sec.items.length, "item")})`);
  });

  return lines;
}

/**
 * Saves a quote. Moving it to Accepted takes its products out of stock; moving it off Accepted puts them back.
 * While it is accepted on a CRM record its products and quantities are locked, so stock always matches the quote.
 */
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = Number(params.id);
  const [me, existing, stages] = await Promise.all([
    getCurrentAppUser(),
    sql`SELECT id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency FROM quotes WHERE id = ${id}`,
    listStages(),
  ]);
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = (await req.json()) as Partial<Quote>;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (body.sections && !hasItems(body.sections)) return NextResponse.json({ error: EMPTY_QUOTE_MESSAGE }, { status: 400 });
  const [current] = await assembleQuotes(existing);
  const merged = { ...current, ...body };

  let saved;
  try {
    saved = await withTransaction(async (db) => {
      const [locked] = (await db.query(`SELECT status FROM quotes WHERE id = $1 FOR UPDATE`, [id])).rows;
      if (!locked) throw new HttpError(404, "Not found");
      if (locked.status !== current.status) throw new HttpError(409, "Someone else just changed this quote. Reload the page and try again.");
      const [record] = (await db.query(
        `SELECT id, customer_name, stage FROM projects WHERE quote_id = $1 AND confirmed_at IS NOT NULL AND stage <> 'Cancelled' LIMIT 1`, [id],
      )).rows;

      let returned: { units: number; projectId: number; customerName: string } | null = null;
      if (record && merged.status !== "Accepted") {
        if (stagePhase(stages, record.stage) === "done") {
          throw new HttpError(409, `"${record.customer_name}" is already at ${record.stage}, so this quote has to stay Accepted.`);
        }
        const units = await returnDealStock(db, record.id, `quote ${current.number} changed to ${merged.status}`, me.id);
        returned = { units, projectId: record.id, customerName: record.customer_name };
      } else if (record && body.sections) {
        const before = quoteDemand(current.sections);
        const after = quoteDemand(body.sections);
        if (before.size !== after.size || [...before].some(([pid, qty]) => after.get(pid) !== qty)) {
          throw new HttpError(409, "This quote is accepted and its products are out of stock already. Change the status back first to edit products or quantities.");
        }
      }

      const quoteRows = (await db.query(
        `UPDATE quotes SET customer_id = $2, client = $3, date = $4, valid_until = $5, status = $6, currency = $7 WHERE id = $1
         RETURNING id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency`,
        [id, merged.customerId, merged.client, merged.date, merged.validUntil, merged.status, merged.currency ?? "INR"],
      )).rows;
      if (body.sections) await replaceQuoteSections(db, id, body.sections);
      const deal = merged.status === "Accepted" && current.status !== "Accepted" ? await acceptDeal(db, id, me) : null;
      return { quoteRows, deal, returned };
    });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  const { quoteRows, deal, returned } = saved;

  const [assembled] = await assembleQuotes(quoteRows);
  const entries: LogActionInput[] = [];
  let notify: Promise<void> | undefined;

  {
    const headerBefore = { client: current.client, date: current.date, validUntil: current.validUntil, status: current.status };
    const headerAfter = { client: assembled.client, date: assembled.date, validUntil: assembled.validUntil, status: assembled.status };
    const headerChanges = diffFields(headerBefore, headerAfter);
    const sectionLines = body.sections ? describeSectionChanges(current.sections, assembled.sections) : [];

    if (headerChanges || sectionLines.length > 0) {
      const changedKeys = Object.keys(headerChanges?.after ?? {});
      const isStatusOnly = sectionLines.length === 0 && changedKeys.length === 1 && changedKeys[0] === "status";
      let summary = `Updated quote ${assembled.number}`;
      if (isStatusOnly) {
        summary = `Changed quote ${assembled.number} status from ${current.status} to ${assembled.status}`;
      } else if (sectionLines.length > 0) {
        summary = `Updated quote ${assembled.number} — ${sectionLines.join(", ")}`;
      }
      entries.push({
        module: "Quote",
        action: isStatusOnly ? "status_change" : "update",
        entityType: "quote",
        entityId: assembled.id,
        entityName: assembled.number,
        summary,
        changes: headerChanges,
        metadata: sectionLines.length > 0 ? { sectionChanges: sectionLines } : undefined,
        actor: me,
      });
    }

    if (current.status !== assembled.status && (assembled.status === "Accepted" || assembled.status === "Rejected")) {
      notify = notifyQuoteStatus({ id: assembled.id, number: assembled.number }, assembled.status, me.id);
    }
  }

  if (returned) {
    entries.push({
      module: "Projects",
      action: "status_change",
      entityType: "project",
      entityId: returned.projectId,
      entityName: returned.customerName,
      summary: `Unconfirmed project ${returned.customerName} — quote ${assembled.number} is now ${assembled.status}, ${plural(returned.units, "unit")} returned to stock`,
      changes: { before: { confirmed: true }, after: { confirmed: false } },
      actor: me,
    });
  }

  await Promise.all([deal ? announceDeal(deal, me, entries) : logActions(entries), notify]);

  const stock = deal ? { taken: deal.taken, waiting: deal.waiting } : returned ? { returned: returned.units } : undefined;
  return NextResponse.json({ ...assembled, ...(stock ? { stock } : {}) });
}

export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "deleteQuote")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid quote id" }, { status: 400 });
  // A confirmed CRM deal holds stock against this quote; deleting it would orphan the reservation and the order slip.
  const locked = await sql`SELECT customer_name FROM projects WHERE quote_id = ${id} AND confirmed_at IS NOT NULL LIMIT 1`;
  if (locked.length) {
    return NextResponse.json({ error: `This quote is confirmed on the CRM record "${locked[0].customer_name}". Cancel that record first.` }, { status: 409 });
  }
  const existing = await sql`SELECT id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency FROM quotes WHERE id = ${id}`;
  const [toDelete] = existing.length > 0 ? await assembleQuotes(existing) : [null];
  await sql`DELETE FROM quotes WHERE id = ${id}`;

  if (toDelete) {
    const { grandTotal } = calcQuoteTotal(toDelete);
    await logAction({
      module: "Quote",
      action: "delete",
      entityType: "quote",
      entityId: toDelete.id,
      entityName: toDelete.number,
      summary: `Deleted quote ${toDelete.number} (client: ${toDelete.client}, total: ${formatCurrency(grandTotal, toDelete.currency)})`,
      changes: { before: { number: toDelete.number, client: toDelete.client, status: toDelete.status, grandTotal } },
      actor: me,
    });
  }

  return NextResponse.json({ ok: true });
}
