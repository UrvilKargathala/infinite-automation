import { NextResponse } from "next/server";
import { sql, withTransaction } from "@/lib/db";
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

export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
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
  // `prices` is the product's whole price list, so a currency that isn't in it was removed. The old single price is the
  // INR one: it has to go with it, or it would show up again as the INR price.
  const prices = body.prices && Object.entries(body.prices).filter(([, price]) => price != null);
  const inr = body.prices ? body.prices.INR ?? null : merged.price;
  const updated = await withTransaction(async (db) => {
    const [row] = (await db.query(
      `UPDATE products SET name = $2, sku = $3, brand = $4, category = $5, hsn = $6, description = $7, price = $8, status = $9
       WHERE id = $1 RETURNING *`,
      [id, merged.name, merged.sku, merged.brand, merged.category, merged.hsn, merged.description, inr, merged.status],
    )).rows;
    if (prices) {
      await db.query(`DELETE FROM product_prices WHERE product_id = $1 AND currency <> ALL($2::text[])`, [id, prices.map(([c]) => c)]);
      await db.query(
        `INSERT INTO product_prices (product_id, currency, price) SELECT $1, unnest($2::text[]), unnest($3::numeric[])
         ON CONFLICT (product_id, currency) DO UPDATE SET price = EXCLUDED.price`,
        [id, prices.map(([c]) => c), prices.map(([, price]) => price)],
      );
    }
    return toProduct(row, (await db.query(`SELECT * FROM product_prices WHERE product_id = $1`, [id])).rows);
  });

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

export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "editProducts")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number(params.id);
  // A product inside a kit can't go — say which kits, so the user knows where to remove it.
  const inKits = await sql`SELECT k.name FROM kit_items ki JOIN kits k ON k.id = ki.kit_id WHERE ki.product_id = ${id} ORDER BY k.name`;
  if (inKits.length) {
    return NextResponse.json({ error: `This product is part of ${inKits.length === 1 ? "the kit" : "kits"} ${inKits.map((k) => `"${k.name}"`).join(", ")}. Remove it from ${inKits.length === 1 ? "that kit" : "those kits"} first, or set it to Inactive.` }, { status: 409 });
  }
  const existing = await sql`SELECT * FROM products WHERE id = ${id}`;
  if (existing.length === 0) return NextResponse.json({ error: "This product no longer exists" }, { status: 404 });
  const existingPrices = await sql`SELECT * FROM product_prices WHERE product_id = ${id}`;
  try {
    // Deleting a product also deletes its stock movements, so one that has stock or any stock history stays.
    const gone = await sql`
      DELETE FROM products p WHERE id = ${id} AND physical_stock = 0
        AND NOT EXISTS (SELECT 1 FROM stock_movements m WHERE m.product_id = p.id)
      RETURNING id`;
    if (gone.length === 0) {
      const stock = Number(existing[0].physical_stock);
      return NextResponse.json({ error: `This product has ${stock > 0 ? `${plural(stock, "unit")} in stock` : "stock history"}, so it can't be deleted. Set it to Inactive instead.` }, { status: 409 });
    }
  } catch (err) {
    // 23503 / 23001 = foreign key (ON DELETE RESTRICT reports as 23001): the product is reserved on a confirmed
    // project or listed on a vendor PO.
    const code = (err as { code?: string }).code;
    if (code === "23503" || code === "23001") {
      return NextResponse.json({ error: "This product has stock, reservations or purchase orders, so it can't be deleted. Set it to Inactive instead." }, { status: 409 });
    }
    throw err;
  }

  const deleted = toProduct(existing[0], existingPrices);
  await logAction({
    module: "Master",
    action: "delete",
    entityType: "product",
    entityId: deleted.id,
    entityName: deleted.name,
    summary: `Deleted product ${deleted.name} (SKU: ${deleted.sku})`,
    changes: { before: { ...deleted } },
  });

  return NextResponse.json({ ok: true });
}
