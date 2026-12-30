import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { can } from "@/lib/utils/permissions";
import { logAction } from "@/lib/api/audit";
import { priceError } from "@/lib/utils/productRules";
import type { Product } from "@/types";
import { isCurrencyCode, type CurrencyCode } from "@/lib/utils/currency";

export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "excelImport")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = (await req.json()) as {
    items: (Omit<Product, "id"> & { prices?: Partial<Record<CurrencyCode, number>>; physicalStock?: number; minBuffer?: number })[];
    filename?: string;
  };
  const { items } = body;
  if (!Array.isArray(items) || items.length === 0) return NextResponse.json({ error: "No products to import" }, { status: 400 });
  const wholeOrEmpty = (n: unknown) => n === undefined || (typeof n === "number" && Number.isInteger(n) && n >= 0);
  const rows: Record<string, unknown>[] = [];
  for (const p of items) {
    const prices = Object.fromEntries(Object.entries({ ...p.prices, INR: p.prices?.INR ?? p.price }).filter(([c, v]) => v != null && isCurrencyCode(c)));
    const problem = !p.name?.trim() ? "a product has no name"
      : !p.brand?.trim() ? `"${p.name}" has no brand`
      : priceError(prices) ? `"${p.name}" has a price below 0`
      : !wholeOrEmpty(p.physicalStock) || !wholeOrEmpty(p.minBuffer) ? `"${p.name}" has a stock figure that isn't a whole number, 0 or more`
      : p.status !== "Active" && p.status !== "Inactive" ? `"${p.name}" has an unknown status`
      : null;
    if (problem) return NextResponse.json({ error: `Nothing was imported: ${problem}. Fix it in the file and import again.` }, { status: 400 });
    rows.push({
      name: p.name, sku: p.sku ?? "", brand: p.brand, category: p.category ?? "", hsn: p.hsn ?? "", description: p.description ?? "",
      status: p.status, physical_stock: p.physicalStock ?? 0, min_buffer: p.minBuffer ?? 0, prices,
    });
  }

  // One statement for the whole file: every product is added with its prices and opening stock, or none is.
  await sql.query(
    `WITH src AS MATERIALIZED (
       SELECT nextval('products_id_seq')::int AS id, r.*
         FROM jsonb_to_recordset($1::jsonb) AS r(name text, sku text, brand text, category text, hsn text, description text, status text,
              physical_stock int, min_buffer int, prices jsonb)
     ), product AS (
       INSERT INTO products (id, name, sku, brand, category, hsn, description, price, status, physical_stock, min_buffer)
       SELECT id, name, sku, brand, category, hsn, description, (prices->>'INR')::numeric, status, physical_stock, min_buffer FROM src
     ), price AS (
       INSERT INTO product_prices (product_id, currency, price)
       SELECT src.id, e.key, e.value::numeric FROM src, jsonb_each_text(src.prices) AS e
     )
     INSERT INTO stock_movements (product_id, delta, reason, note, user_id)
     SELECT id, physical_stock, 'ADJUST', $2, $3::int FROM src WHERE physical_stock > 0`,
    [JSON.stringify(rows), `Opening stock from ${body.filename ?? "Excel import"}`, me.id],
  );
  const count = rows.length;

  const brandBreakdown: Record<string, number> = {};
  for (const p of items) {
    brandBreakdown[p.brand] = (brandBreakdown[p.brand] ?? 0) + 1;
  }

  await logAction({
    module: "Master",
    action: "import",
    entityType: "product",
    entityId: null,
    summary: `Imported ${count} products from Excel file ${body.filename ?? "unknown"}`,
    metadata: { filename: body.filename ?? null, rowCount: count, brandBreakdown },
  });

  return NextResponse.json({ imported: count }, { status: 201 });
}
