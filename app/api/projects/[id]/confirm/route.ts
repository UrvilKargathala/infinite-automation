import { plural } from "@/lib/utils/plural";
import { NextResponse } from "next/server";
import { withTransaction, HttpError } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logAction } from "@/lib/api/audit";
import { notifyAssignee, notifyQuoteStatus } from "@/lib/api/notifications";
import { QUOTE_PRODUCT_LINES, toProject } from "@/lib/inventoryDb";
import { STAGE_CONFIRM_ORDER } from "@/lib/utils/pipeline";

/**
 * confirmInquiryAndAllocate: marks the project confirmed, sets its quote to Accepted and reserves
 * every catalogue product on that quote. The project row is locked first, so two people pressing
 * Confirm at once can't reserve twice — the second one sees confirmed_at and is refused.
 * A record still in an earlier stage (Inquiry, Quote, custom pre-sale stages) moves to Confirm Order, so a
 * confirmed deal never sits in — or counts as — pre-sale. A record already at or past Confirm Order stays put.
 */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = Number(params.id);

  try {
    const result = await withTransaction(async (db) => {
      const [p] = (await db.query(`SELECT id, quote_id, stage, confirmed_at FROM projects WHERE id = $1 FOR UPDATE`, [id])).rows;
      if (!p) throw new HttpError(404, "Project not found");
      if (p.confirmed_at) throw new HttpError(409, "This project is already confirmed");
      if (p.stage === "Cancelled") throw new HttpError(409, "A cancelled project can't be confirmed");
      if (!p.quote_id) throw new HttpError(400, "Link a quote to this project before confirming it");

      const [quote] = (await db.query(`SELECT number FROM quotes WHERE id = $1`, [p.quote_id])).rows;
      // Same product in several sections (or inside several kits) becomes one reservation line.
      const items = (await db.query(
        `SELECT ql.product_id, SUM(ql.qty)::int AS qty
           FROM ${QUOTE_PRODUCT_LINES} ql JOIN quote_sections qs ON qs.id = ql.section_id
          WHERE qs.quote_id = $1
          GROUP BY ql.product_id
         HAVING SUM(ql.qty) > 0`,
        [p.quote_id],
      )).rows as { product_id: number; qty: number }[];
      if (items.length === 0) throw new HttpError(400, `Quote ${quote?.number ?? ""} has no catalogue products to reserve`);

      await db.query(
        `INSERT INTO inventory_allocations (project_id, product_id, qty)
         SELECT $1, unnest($2::int[]), unnest($3::int[])`,
        [id, items.map((i) => i.product_id), items.map((i) => i.qty)],
      );
      await db.query(`UPDATE quotes SET status = 'Accepted' WHERE id = $1`, [p.quote_id]);
      const [pos] = (await db.query(
        `SELECT (SELECT position FROM pipeline_stages WHERE name = $1) AS current,
                (SELECT position FROM pipeline_stages WHERE name = $2) AS confirm`,
        [p.stage, STAGE_CONFIRM_ORDER],
      )).rows;
      const moveStage = pos.current != null && pos.confirm != null && Number(pos.current) < Number(pos.confirm);
      const [row] = (await db.query(
        `UPDATE projects
            SET confirmed_at = now(),
                stage = CASE WHEN $2 THEN $3 ELSE stage END,
                last_stage_change = CASE WHEN $2 THEN now() ELSE last_stage_change END
          WHERE id = $1
         RETURNING id, customer_id, customer_name, site_address, assigned, architect, quote_id, notes, stage,
                   created_at::text, last_stage_change::text, confirmed_at::text`,
        [id, moveStage, STAGE_CONFIRM_ORDER],
      )).rows;
      if (moveStage) await db.query(`INSERT INTO project_stage_events (project_id, stage) VALUES ($1, $2)`, [id, STAGE_CONFIRM_ORDER]);

      return {
        project: toProject(row), quoteNumber: quote?.number as string, lines: items.length, units: items.reduce((s, i) => s + i.qty, 0),
        movedFrom: moveStage ? (p.stage as string) : null,
      };
    });

    await logAction({
      module: "Projects",
      action: "status_change",
      entityType: "project",
      entityId: result.project.id,
      entityName: result.project.customerName,
      summary: `Confirmed project ${result.project.customerName} — reserved ${plural(result.units, "unit")} across ${plural(result.lines, "product")} from quote ${result.quoteNumber}`,
      changes: { before: { confirmed: false }, after: { confirmed: true, quote: result.quoteNumber } },
      actor: me,
    });
    if (result.movedFrom) {
      await logAction({
        module: "Projects",
        action: "stage_change",
        entityType: "project",
        entityId: result.project.id,
        entityName: result.project.customerName,
        summary: `Moved ${result.project.customerName} from ${result.movedFrom} to ${STAGE_CONFIRM_ORDER} on confirming the deal`,
        changes: { before: { stage: result.movedFrom }, after: { stage: STAGE_CONFIRM_ORDER } },
        actor: me,
      });
    }

    // The quote went Accepted here (not on the Quote page), so send the same quote alert, and tell the assignee.
    if (result.project.quoteId) await notifyQuoteStatus({ id: result.project.quoteId, number: result.quoteNumber }, "Accepted", me.id);
    await notifyAssignee(result.project.assigned, me.id, `${me.fullName} confirmed ${result.project.customerName} — ${plural(result.units, "unit")} reserved`, "#10B981", `/crm?open=${result.project.id}`);

    return NextResponse.json(result.project);
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
