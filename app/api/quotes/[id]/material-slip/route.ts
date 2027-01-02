import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { loadSlipLines, loadStockRows, viaSql } from "@/lib/inventoryDb";
import { assembleQuotes } from "@/lib/quotesDb";
import { customerSiteAddress } from "@/lib/utils/customer";
import { quoteDemand, stockStatus } from "@/lib/utils/inventory";
import { materialSlip, type MaterialSlipData, type SlipProduct } from "@/lib/utils/materialSlip";

export const dynamic = "force-dynamic";

/** What a quote's job needs, against the stock right now. Reads only: printing a slip never holds or moves stock. */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const [quoteRows, [record], [customer]] = await Promise.all([
    sql`SELECT id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency, install_charge FROM quotes WHERE id = ${id}`,
    sql`SELECT id, site_address, confirmed_at FROM projects WHERE quote_id = ${id} AND stage <> 'Cancelled' ORDER BY confirmed_at IS NULL, id LIMIT 1`,
    sql`SELECT c.name, c.phone, c.address, c.city, c.state, c.postcode FROM customers c JOIN quotes q ON q.customer_id = c.id WHERE q.id = ${id}`,
  ]);
  const [quote] = await assembleQuotes(quoteRows);
  if (!quote) return NextResponse.json({ error: "This quote no longer exists" }, { status: 404 });

  // An accepted quote imported from Excel has no confirmed record: it is a past deal that never took stock.
  const stockTaken = quote.status === "Accepted" && !!record?.confirmed_at;
  const ids = [...quoteDemand(quote.sections).keys()];
  const [productRows, stockRows, taken] = await Promise.all([
    sql`SELECT id, name, sku, brand FROM products WHERE id = ANY(${ids})`,
    loadStockRows(viaSql, ids),
    stockTaken ? loadSlipLines(viaSql, record.id as number) : null,
  ]);

  const data: MaterialSlipData = {
    number: quote.number,
    client: (customer?.name as string) || quote.client,
    phone: (customer?.phone as string) ?? "",
    siteAddress: (record?.site_address as string) || (customer ? customerSiteAddress({ address: customer.address ?? "", city: customer.city ?? "", state: customer.state ?? "", postcode: customer.postcode ?? "" }) : ""),
    status: quote.status,
    stockTaken,
    preparedBy: me.fullName,
    slip: materialSlip(
      quote.sections,
      new Map(productRows.map((p) => [p.id as number, { name: p.name, sku: p.sku, brand: p.brand } as SlipProduct])),
      new Map(stockRows.map((r) => [r.productId, stockStatus(r)])),
      taken && new Map(taken.map((l) => [l.productId, l.shippedQty])),
    ),
  };
  return NextResponse.json(data);
}
