import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { can } from "@/lib/utils/permissions";
import { logAction, diffFields } from "@/lib/api/audit";
import { formatCurrency } from "@/lib/utils/currency";
import { plural } from "@/lib/utils/plural";
import { priceError, skuKey, skuTakenMessage } from "@/lib/utils/productRules";
import type { Product } from "@/types";
import type { CurrencyCode } from "@/lib/utils/currency";

function toProduct(row: Record<string, unknown>, priceRows: Record<string, unknown>[] = []): Product {
  const prices: Partial<Record<CurrencyCode, number>> = {};
  for (const pr of priceRows) {
    prices[pr.currency as CurrencyCode] = Number(pr.price);
  }
  return {
    id: row.id as number,
    name: row.name as string,
    sku: row.sku as string,
    brand: row.brand as string,
    category: row.category as string,
    hsn: row.hsn as string,
    description: row.description as string,
    price: prices.INR ?? (row.price != null ? Number(row.price) : null),
    prices,
    status: row.status as Product["status"],
  };
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "editProducts")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number(params.id);
  const body = (await req.json()) as Partial<Omit<Product, "id">> & { prices?: Partial<Record<CurrencyCode, number>> };

  const existing = await sql`SELECT * FROM products WHERE id = ${id}`;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const existingPrices = await sql`SELECT * FROM product_prices WHERE product_id = ${id}`;
  const before = toProduct(existing[0], existingPrices);

  const invalid = priceError({ ...body.prices, INR: body.prices?.INR ?? body.price });
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });
  // Only a changed SKU is checked: some older products share one and must stay editable.
  if (body.sku !== undefined && skuKey(body.sku) && skuKey(body.sku) !== skuKey(before.sku)) {
    const [clash] = await sql`SELECT name FROM products WHERE lower(trim(sku)) = ${skuKey(body.sku)} AND id <> ${id} LIMIT 1`;
    if (clash) return NextResponse.json({ error: skuTakenMessage(body.sku, clash.name) }, { status: 409 });
  }

  const merged = { ...before, ...body };
  const rows = await sql`
    UPDATE products SET name = ${merged.name}, sku = ${merged.sku}, brand = ${merged.brand},
      category = ${merged.category}, hsn = ${merged.hsn}, description = ${merged.description},
      price = ${merged.prices?.INR ?? merged.price}, status = ${merged.status}
    WHERE id = ${id}
    RETURNING *
  `;

  if (body.prices) {
    for (const [currency, price] of Object.entries(body.prices)) {
      if (price != null) {
        await sql`INSERT INTO product_prices (product_id, currency, price) VALUES (${id}, ${currency}, ${price}) ON CONFLICT (product_id, currency) DO UPDATE SET price = ${price}`;
      } else {
        await sql`DELETE FROM product_prices WHERE product_id = ${id} AND currency = ${currency}`;
      }
    }
  }

  const updatedPrices = await sql`SELECT * FROM product_prices WHERE product_id = ${id}`;
  const updated = toProduct(rows[0], updatedPrices);

  const { id: _bid, ...beforeFields } = before;
  const { id: _aid, ...afterFields } = updated;
  const changes = diffFields(beforeFields, afterFields);
  if (changes) {
    let summary = `Updated product ${updated.name}`;
    const changedKeys = Object.keys(changes.after ?? {});
    if (changedKeys.length === 1 && changedKeys[0] === "status") {
      summary = `Changed ${updated.name} status from ${before.status} to ${updated.status}`;
    }
    await logAction({
      module: "Master",
      action: "update",
      entityType: "product",
      entityId: updated.id,
      entityName: updated.name,
      summary,
      changes,
    });
  }

  return NextResponse.json(updated);
}

/**
 * What still uses a product and so keeps it from being deleted, naming each kit, purchase order and order, with how
 * to free it where that's possible. Null when it can go. Stock and stock history alone never block a delete.
 */
async function whyKept(id: number): Promise<string | null> {
  const kits = await sql`SELECT k.name FROM kit_items ki JOIN kits k ON k.id = ki.kit_id WHERE ki.product_id = ${id} ORDER BY k.name`;
  const pos = await sql`
    SELECT v.number, v.status,
           v.status IN ('Draft', 'Cancelled') AND NOT EXISTS (SELECT 1 FROM vendor_po_items r WHERE r.po_id = v.id AND r.qty_received > 0) AS removable
      FROM vendor_po_items i JOIN vendor_pos v ON v.id = i.po_id WHERE i.product_id = ${id} ORDER BY v.id`;
  const orders = await sql`
    SELECT p.customer_name, p.stage FROM inventory_allocations a JOIN projects p ON p.id = a.project_id WHERE a.product_id = ${id} ORDER BY p.id`;
  const reasons = [
    ...kits.map((k) => `It's in the kit "${k.name}". Remove it from that kit first.`),
    ...pos.map((v) => `It's on purchase order ${v.number} (${v.status}). ${v.removable ? "Delete that purchase order first." : "That is kept as a record."}`),
    ...orders.map((o) => `It's in the order for ${o.customer_name} (${o.stage}). ${o.stage === "Cancelled" ? "Delete that CRM record first." : "That is kept as a record."}`),
  ];
  return reasons.length > 0 ? reasons.join("\n") : null;
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "editProducts")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number(params.id);
  const blocked = await whyKept(id);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 409 });
  const existing = await sql`SELECT * FROM products WHERE id = ${id}`;
  const existingPrices = await sql`SELECT * FROM product_prices WHERE product_id = ${id}`;
  try {
    await sql`DELETE FROM products WHERE id = ${id}`;
  } catch (err) {
    // 23503 / 23001 = foreign key (ON DELETE RESTRICT reports as 23001): something started using it since the check above.
    const code = (err as { code?: string }).code;
    if (code === "23503" || code === "23001") {
      return NextResponse.json({ error: (await whyKept(id)) ?? "Something still uses this product." }, { status: 409 });
    }
    throw err;
  }

  if (existing.length > 0) {
    const deleted = toProduct(existing[0], existingPrices);
    const units = Number(existing[0].physical_stock ?? 0);
    await logAction({
      module: "Master",
      action: "delete",
      entityType: "product",
      entityId: deleted.id,
      entityName: deleted.name,
      summary: `Deleted product ${deleted.name} (SKU: ${deleted.sku})` + (units > 0 ? ` with ${plural(units, "unit")} in stock` : ""),
      changes: { before: { ...deleted } },
    });
  }

  return NextResponse.json({ ok: true });
}
