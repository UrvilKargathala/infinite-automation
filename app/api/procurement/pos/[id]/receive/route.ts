import { plural } from "@/lib/utils/plural";
import { NextResponse } from "next/server";
import { withTransaction, HttpError } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { can } from "@/lib/utils/permissions";
import { logAction } from "@/lib/api/audit";
import { createNotifications } from "@/lib/api/notifications";
import { fillWaitingOrders } from "@/lib/dealStock";
import { loadPurchaseOrders, viaTx } from "@/lib/inventoryDb";

/**
 * receiveVendorPODelivery (goods-received note). Body: { lines: [{ itemId, qty }] }.
 * Adds each qty to physical stock and to the PO line's received count, writes a GRN row per product to the
 * stock history, then sets the PO to Received (every line in full) or Partially Received.
 * Receiving more than was ordered is allowed — suppliers over-ship — and noted in the audit log.
 * Accepted orders waiting for these products take what they need straight away, first accepted first served.
 */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "editStock")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = Number(params.id);
  const body = (await req.json()) as { lines?: { itemId: number; qty: number }[] };
  const lines = (body.lines ?? []).filter((l) => l.qty !== 0);

  try {
    const result = await withTransaction(async (db) => {
      const [po] = (await db.query(`SELECT number, status FROM vendor_pos WHERE id = $1 FOR UPDATE`, [id])).rows;
      if (!po) throw new HttpError(404, "Purchase order not found");
      if (po.status !== "Issued" && po.status !== "Partially Received") {
        throw new HttpError(409, po.status === "Draft" ? `${po.number} hasn't been issued yet — issue it first` : `${po.number} is ${po.status} and can't take a delivery`);
      }
      if (lines.length === 0) throw new HttpError(400, "Enter a quantity for at least one product");
      if (new Set(lines.map((l) => l.itemId)).size !== lines.length) throw new HttpError(400, "Each product can only appear once");

      const items = new Map((await db.query(
        `SELECT i.id, i.product_id, i.qty_ordered, i.qty_received, p.name
           FROM vendor_po_items i JOIN products p ON p.id = i.product_id WHERE i.po_id = $1`,
        [id],
      )).rows.map((r) => [r.id as number, r]));

      for (const l of lines) {
        if (!items.has(l.itemId)) throw new HttpError(400, "That line isn't on this PO");
        if (!Number.isInteger(l.qty) || l.qty < 0) throw new HttpError(400, `Quantity for ${items.get(l.itemId)!.name} must be a whole number`);
      }

      await db.query(`SELECT id FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [lines.map((l) => items.get(l.itemId)!.product_id)]);

      let units = 0;
      const over: string[] = [];
      for (const l of lines) {
        const item = items.get(l.itemId)!;
        units += l.qty;
        if (item.qty_received + l.qty > item.qty_ordered) over.push(item.name as string);
      }
      // A PO lists each product once, so one line is one product.
      await db.query(
        `WITH got AS (SELECT * FROM unnest($1::int[], $2::int[]) AS g(item_id, qty)),
              line AS (
                UPDATE vendor_po_items i SET qty_received = i.qty_received + g.qty FROM got g WHERE i.id = g.item_id
                RETURNING i.product_id, g.qty
              ),
              shelf AS (UPDATE products p SET physical_stock = p.physical_stock + l.qty FROM line l WHERE p.id = l.product_id)
         INSERT INTO stock_movements (product_id, delta, reason, note, po_id, user_id)
         SELECT product_id, qty, 'GRN', $3::text, $4::int, $5::int FROM line`,
        [lines.map((l) => l.itemId), lines.map((l) => l.qty), `Received on ${po.number}`, id, me.id],
      );

      const [{ complete }] = (await db.query(`SELECT bool_and(qty_received >= qty_ordered) AS complete FROM vendor_po_items WHERE po_id = $1`, [id])).rows;
      const status = complete ? "Received" : "Partially Received";
      await db.query(`UPDATE vendor_pos SET status = $2 WHERE id = $1`, [id, status]);

      const filled = await fillWaitingOrders(db, lines.map((l) => items.get(l.itemId)!.product_id), me.id);
      const [updated] = await loadPurchaseOrders(viaTx(db), [id]);
      return { updated, units, over, from: po.status as string, toOrders: [...filled.values()].reduce((s, n) => s + n, 0) };
    });

    await logAction({
      module: "Inventory",
      action: "update",
      entityType: "vendor_po",
      entityId: id,
      entityName: result.updated.number,
      summary: `Received ${plural(result.units, "unit")} on vendor PO ${result.updated.number} (${result.from} → ${result.updated.status})` +
        (result.over.length > 0 ? ` — over-received: ${result.over.join(", ")}` : "") +
        (result.toOrders > 0 ? ` — ${plural(result.toOrders, "unit")} went to orders waiting for stock` : ""),
      changes: { before: { status: result.from }, after: { status: result.updated.status } },
      metadata: { received: lines },
      actor: me,
    });
    if (result.updated.createdBy && result.updated.createdBy !== me.id) {
      await createNotifications([result.updated.createdBy], `${me.fullName} received ${plural(result.units, "unit")} on ${result.updated.number} (${result.updated.status})`, "#10B981", `/procurement?open=${id}`);
    }
    return NextResponse.json({ ...result.updated, toOrders: result.toOrders });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
