import type { PoolClient } from "@neondatabase/serverless";
import { HttpError } from "@/lib/db";
import { logActions, type LogActionInput } from "@/lib/api/audit";
import { notifyAssignee } from "@/lib/api/notifications";
import { QUOTE_PRODUCT_LINES, toProject, viaTx } from "@/lib/inventoryDb";
import { customerSiteAddress } from "@/lib/utils/customer";
import { splitReadyBackordered } from "@/lib/utils/inventory";
import { STAGE_CONFIRM_ORDER, STAGE_INSTALL } from "@/lib/utils/pipeline";
import { plural } from "@/lib/utils/plural";
import type { Project, Role } from "@/types";

/**
 * Accepting a quote takes its products out of stock at once. On `inventory_allocations`, `shipped_qty` is the number
 * of units already taken from physical stock; qty − shipped_qty is still waiting for stock (status `Reserved`).
 * Everything here runs inside withTransaction(). Lock order everywhere: quote → project → products → allocations.
 */

interface Actor { id: number; fullName: string; role: Role }

export const PROJECT_COLUMNS = `id, customer_id, customer_name, site_address, assigned, architect, quote_id, notes, stage,
  created_at::text, last_stage_change::text, confirmed_at::text`;

/**
 * Hands physical stock to accepted orders still waiting for it, first accepted first served. Call it after anything
 * that adds stock or adds an order. Returns the units taken per project.
 */
export async function fillWaitingOrders(db: PoolClient, productIds: number[], userId: number): Promise<Map<number, number>> {
  const taken = new Map<number, number>();
  if (productIds.length === 0) return taken;
  const stock = (await db.query(`SELECT id, physical_stock FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [productIds])).rows;
  const waiting = (await db.query(
    `SELECT a.id, a.project_id, a.product_id, a.qty - a.shipped_qty AS outstanding, a.created_at::text AS created_at, p.customer_name
       FROM inventory_allocations a JOIN projects p ON p.id = a.project_id
      WHERE a.status = 'Reserved' AND a.product_id = ANY($1::int[]) ORDER BY a.id FOR UPDATE OF a`,
    [productIds],
  )).rows;
  const split = splitReadyBackordered(
    waiting.map((r) => ({ id: r.id, productId: r.product_id, outstanding: r.outstanding, createdAt: r.created_at })),
    new Map(stock.map((r) => [r.id as number, r.physical_stock as number])),
  );
  const fills = waiting.map((r) => ({ ...r, units: split.get(r.id)?.ready ?? 0 })).filter((r) => r.units > 0);
  if (fills.length === 0) return taken;
  // One statement for every line: the order's taken count, the shelf stock and the stock history move together.
  await db.query(
    `WITH fill AS (SELECT * FROM unnest($1::int[], $2::int[], $3::text[]) AS f(id, units, note)),
          line AS (
            UPDATE inventory_allocations a
               SET shipped_qty = a.shipped_qty + f.units, status = CASE WHEN a.shipped_qty + f.units = a.qty THEN 'Shipped' ELSE a.status END
              FROM fill f WHERE a.id = f.id
            RETURNING a.product_id, a.project_id, f.units, f.note
          ),
          shelf AS (
            UPDATE products p SET physical_stock = p.physical_stock - t.units
              FROM (SELECT product_id, SUM(units)::int AS units FROM line GROUP BY product_id) t WHERE p.id = t.product_id
          )
     INSERT INTO stock_movements (product_id, delta, reason, note, project_id, user_id)
     SELECT product_id, -units, 'SHIP', note, project_id, $4::int FROM line`,
    [fills.map((r) => r.id), fills.map((r) => r.units), fills.map((r) => `Accepted order for ${r.customer_name}`), userId],
  );
  for (const r of fills) taken.set(r.project_id, (taken.get(r.project_id) ?? 0) + r.units);
  return taken;
}

export interface AcceptedDeal {
  project: Project;
  quoteNumber: string;
  created: boolean;          // the CRM record was made by this acceptance
  movedFrom: string | null;  // stage it was moved from, if it was still before Confirm Order
  products: number;
  taken: number;             // units taken out of stock now
  waiting: number;           // units there was no stock for
}

/**
 * Accepts a quote: confirms its CRM record (the given one, else the one linked to the quote, else the customer's open
 * record, else a new one) and takes its products out of stock. The quote row is locked first, so a quote can never be taken from stock twice.
 * Returns null when there is nothing to do: already accepted on a record, or no catalogue products on the quote.
 */
export async function acceptDeal(db: PoolClient, quoteId: number, me: Actor, projectId?: number): Promise<AcceptedDeal | null> {
  const [quote] = (await db.query(`SELECT id, number, customer_id, client FROM quotes WHERE id = $1 FOR UPDATE`, [quoteId])).rows;
  if (!quote) throw new HttpError(404, "Quote not found");
  const [already] = (await db.query(
    `SELECT id, customer_name FROM projects WHERE quote_id = $1 AND confirmed_at IS NOT NULL AND stage <> 'Cancelled' LIMIT 1`, [quoteId],
  )).rows;
  if (already) {
    if (projectId === undefined) return null;
    throw new HttpError(409, already.id === projectId ? "This project is already confirmed" : `Quote ${quote.number} is already confirmed on the CRM record "${already.customer_name}"`);
  }

  // Same product in several sections (or inside several kits) becomes one line.
  const items = (await db.query(
    `SELECT ql.product_id, SUM(ql.qty)::int AS qty
       FROM ${QUOTE_PRODUCT_LINES} ql JOIN quote_sections qs ON qs.id = ql.section_id
      WHERE qs.quote_id = $1 GROUP BY ql.product_id HAVING SUM(ql.qty) > 0`,
    [quoteId],
  )).rows as { product_id: number; qty: number }[];
  await db.query(`UPDATE quotes SET status = 'Accepted' WHERE id = $1`, [quoteId]);
  if (items.length === 0) {
    if (projectId === undefined) return null;
    throw new HttpError(400, `Quote ${quote.number} has no catalogue products to take from stock`);
  }

  let [record] = (await db.query(
    projectId !== undefined
      ? `SELECT id, stage FROM projects WHERE id = $1 FOR UPDATE`
      : `SELECT id, stage FROM projects WHERE quote_id = $1 AND confirmed_at IS NULL AND stage <> 'Cancelled' ORDER BY id DESC LIMIT 1 FOR UPDATE`,
    [projectId ?? quoteId],
  )).rows;
  if (!record && quote.customer_id) {
    // The customer's open record that has no quote yet. With several open jobs we can't tell which one this quote is
    // for, so none is picked and a new record is made.
    const open = (await db.query(
      `SELECT p.id, p.stage FROM projects p JOIN pipeline_stages s ON s.name = p.stage
        WHERE p.customer_id = $1 AND p.quote_id IS NULL AND p.confirmed_at IS NULL
          AND s.position < (SELECT position FROM pipeline_stages WHERE name = $2)
        ORDER BY p.id LIMIT 2 FOR UPDATE OF p`,
      [quote.customer_id, STAGE_INSTALL],
    )).rows;
    if (open.length === 1) [record] = open;
  }
  const created = !record;
  if (!record) {
    const [c] = (await db.query(`SELECT address, city, state, postcode, architect FROM customers WHERE id = $1`, [quote.customer_id])).rows;
    const address = c ? customerSiteAddress({ address: c.address ?? "", city: c.city ?? "", state: c.state ?? "", postcode: c.postcode ?? "" }) : "";
    [record] = (await db.query(
      `INSERT INTO projects (customer_id, customer_name, site_address, assigned, architect, quote_id, stage)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, stage`,
      [quote.customer_id, quote.client, address, me.fullName, c?.architect ?? "", quoteId, STAGE_CONFIRM_ORDER],
    )).rows;
  }

  const [pos] = (await db.query(
    `SELECT (SELECT position FROM pipeline_stages WHERE name = $1) AS current, (SELECT position FROM pipeline_stages WHERE name = $2) AS confirm`,
    [record.stage, STAGE_CONFIRM_ORDER],
  )).rows;
  const moveStage = pos.current != null && pos.confirm != null && Number(pos.current) < Number(pos.confirm);
  const [row] = (await db.query(
    `UPDATE projects
        SET confirmed_at = now(), quote_id = $4, stage = CASE WHEN $2 THEN $3 ELSE stage END,
            last_stage_change = CASE WHEN $2 THEN now() ELSE last_stage_change END
      WHERE id = $1 RETURNING ${PROJECT_COLUMNS}`,
    [record.id, moveStage, STAGE_CONFIRM_ORDER, quoteId],
  )).rows;

  const productIds = items.map((i) => i.product_id);
  await db.query(
    `WITH event AS (INSERT INTO project_stage_events (project_id, stage) SELECT $1::int, $4::text WHERE $5::boolean)
     INSERT INTO inventory_allocations (project_id, product_id, qty) SELECT $1::int, unnest($2::int[]), unnest($3::int[])`,
    [record.id, productIds, items.map((i) => i.qty), STAGE_CONFIRM_ORDER, moveStage || created],
  );
  const taken = (await fillWaitingOrders(db, productIds, me.id)).get(record.id) ?? 0;
  return {
    project: toProject(row), quoteNumber: quote.number, created, movedFrom: moveStage ? record.stage : null,
    products: items.length, taken, waiting: items.reduce((s, i) => s + i.qty, 0) - taken,
  };
}

/**
 * Undoes an acceptance: everything taken goes back into stock and the record is no longer confirmed, so it can be
 * accepted again later. Returned units go straight to other orders waiting for them. Lock the project's quote first.
 */
export async function returnDealStock(db: PoolClient, projectId: number, reason: string, userId: number): Promise<number> {
  const [project] = (await db.query(`SELECT id FROM projects WHERE id = $1 AND confirmed_at IS NOT NULL FOR UPDATE`, [projectId])).rows;
  if (!project) return 0;
  // allocations are read again (by the DELETE) under this product lock: a delivery may have filled a line in between.
  const productIds = (await db.query(
    `SELECT id FROM products WHERE id IN (SELECT product_id FROM inventory_allocations WHERE project_id = $1) ORDER BY id FOR UPDATE`, [projectId],
  )).rows.map((r) => r.id as number);
  const [{ units }] = (await db.query(
    `WITH line AS (DELETE FROM inventory_allocations WHERE project_id = $1 RETURNING product_id, shipped_qty),
          back AS (SELECT product_id, SUM(shipped_qty)::int AS units FROM line GROUP BY product_id HAVING SUM(shipped_qty) > 0),
          shelf AS (UPDATE products p SET physical_stock = p.physical_stock + b.units FROM back b WHERE p.id = b.product_id),
          history AS (
            INSERT INTO stock_movements (product_id, delta, reason, note, project_id, user_id)
            SELECT product_id, units, 'ADJUST', $2::text, $1, $3::int FROM back
          ),
          record AS (UPDATE projects SET confirmed_at = NULL WHERE id = $1)
     SELECT COALESCE(SUM(units), 0)::int AS units FROM back`,
    [projectId, `Returned to stock: ${reason}`, userId],
  )).rows;
  await fillWaitingOrders(db, productIds, userId);
  return units;
}

/**
 * A quote can be linked to one live CRM record, and only to one for its own customer: acceptance takes stock through
 * that link. Lock the quote first. `customerId` undefined skips the customer check (the link itself isn't changing).
 */
export async function checkQuoteLink(db: PoolClient, projectId: number, quoteId: number, customerId?: number | null): Promise<void> {
  const [quote] = (await db.query(`SELECT number, client, customer_id FROM quotes WHERE id = $1`, [quoteId])).rows;
  if (!quote) throw new HttpError(409, "That quote no longer exists. Choose another one.");
  if (customerId !== undefined && quote.customer_id !== customerId) {
    throw new HttpError(409, `Quote ${quote.number} is for ${quote.client}, not for this record's customer`);
  }
  const [other] = (await db.query(`SELECT customer_name FROM projects WHERE quote_id = $1 AND id <> $2 AND stage <> 'Cancelled' LIMIT 1`, [quoteId, projectId])).rows;
  if (other) throw new HttpError(409, `Quote ${quote.number} is already linked to another CRM record, "${other.customer_name}"`);
}

/** Loads a project in a transaction, in the shape the API returns. */
export async function loadProject(db: PoolClient, id: number): Promise<Project> {
  const [row] = await viaTx(db)(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE id = $1`, [id]);
  return toProject(row);
}

/**
 * Audit entries and the assignee's notification for an accepted deal. Call after the transaction has committed.
 * `before` = audit entries for the same save that belong ahead of these (e.g. the quote's own status change).
 */
export async function announceDeal(deal: AcceptedDeal, me: Actor, before: LogActionInput[] = []): Promise<void> {
  const entries = [...before];
  const { project: p } = deal;
  const base = { module: "Projects", entityType: "project", entityId: p.id, entityName: p.customerName, actor: me } as const;
  const stock = `took ${plural(deal.taken, "unit")} out of stock` + (deal.waiting > 0 ? `, ${deal.waiting} waiting for stock` : "");
  if (deal.created) {
    entries.push({ ...base, action: "create", summary: `Created project ${p.customerName} from accepted quote ${deal.quoteNumber}`, changes: { after: { customerName: p.customerName, siteAddress: p.siteAddress, assigned: p.assigned, stage: p.stage } } });
  }
  entries.push({
    ...base, action: "status_change",
    summary: `Confirmed project ${p.customerName} — ${stock} across ${plural(deal.products, "product")} from quote ${deal.quoteNumber}`,
    changes: { before: { confirmed: false }, after: { confirmed: true, quote: deal.quoteNumber } },
  });
  if (deal.movedFrom) {
    entries.push({ ...base, action: "stage_change", summary: `Moved ${p.customerName} from ${deal.movedFrom} to ${p.stage} on confirming the deal`, changes: { before: { stage: deal.movedFrom }, after: { stage: p.stage } } });
  }
  await Promise.all([
    logActions(entries),
    notifyAssignee(p.assigned, me.id, `${me.fullName} confirmed ${p.customerName} — ${stock}`, "#10B981", `/crm?open=${p.id}`),
  ]);
}
