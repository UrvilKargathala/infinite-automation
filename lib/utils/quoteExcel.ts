import * as XLSX from "xlsx";
import type { Customer, Kit, Product, Quote, QuoteItem, QuoteStatus, Section } from "@/types";
import { toISODate } from "@/components/ui/calendar";
import { CURRENCY_CODES, DEFAULT_CURRENCY, priceIn, type CurrencyCode } from "@/lib/utils/currency";
import { readDate, readNumber, readSheet, type ImportProblem } from "@/lib/utils/excelSheet";
import { kitContents, kitPricing, kitQuoteLine } from "@/lib/utils/kits";
import { lineProblem } from "@/lib/utils/quote";

const STATUSES: QuoteStatus[] = ["Draft", "Sent", "Accepted", "Rejected"];

/** One row per line item; a kit is one row (its Kit SKU in the SKU column, its contents alongside). */
export function exportQuotes(quotes: Quote[], products: Product[]) {
  const skuById = new Map(products.map((p) => [p.id, p.sku]));
  const rows = quotes.flatMap((q) =>
    q.sections.flatMap((s) =>
      s.items.map((i) => ({
        "Quote #": q.number,
        Client: q.client,
        Date: q.date,
        "Valid Until": q.validUntil,
        Status: q.status,
        Currency: q.currency,
        Section: s.name,
        SKU: i.components ? i.kitSku ?? "" : (i.productId != null && skuById.get(i.productId)) || "",
        "Product Name": i.name,
        "Kit Contents": i.components ? kitContents(i.components) : "",
        Qty: i.qty,
        Price: i.price,
        "Discount %": i.discount,
        // The whole quote's charge, repeated on each of its rows like the client and dates.
        "Installation Charge": q.installCharge,
      }))
    )
  );
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Quotes");
  XLSX.writeFile(wb, "infinite_quotes_export.xlsx");
  return rows.length;
}

type NewQuote = Omit<Quote, "id" | "number">;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Reads quotes from Excel, checking the whole file: `problems` lists every row to fix, and then nothing should be saved.
 * Rows sharing a "Quote #" become one new quote; the number itself is regenerated. A quote without a Currency is in
 * `fallbackCurrency` (the importer's Settings currency). A line without a price takes the Master File's price.
 * "Installation Charge" belongs to the whole quote and is read from its first row; without it the quote has none.
 * A kit row takes the kit's components as they are today (the sheet's "Kit Contents" column is informational).
 */
export function parseQuotes(buf: ArrayBuffer, products: Product[], customers: Customer[], fallbackCurrency: CurrencyCode = DEFAULT_CURRENCY, kits: Kit[] = []): { quotes: NewQuote[]; problems: ImportProblem[] } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const groups = new Map<string, NewQuote>();
  const problems: ImportProblem[] = [];
  const today = toISODate(new Date());

  for (const r of readSheet(buf)) {
    const report = (message: string) => problems.push({ row: r.row, message });
    const client = r.text("Client");
    const sku = r.text("SKU");
    const productName = r.text("Product Name");
    if (!client && !sku && !productName) continue; // a note or a total, not a quote line

    const key = r.text("Quote #") || `${client}|${r.text("Date")}`;
    let q = groups.get(key);
    if (!q) {
      const customer = customers.find((c) => same(c.name, client));
      if (!client) report("Client is empty");
      else if (!customer) report(`Client "${client}" isn't in Customers. Add them first, or correct the name`);
      const statusText = r.text("Status");
      const status = STATUSES.find((x) => same(x, statusText));
      if (statusText && !status) report(`Status "${statusText}" isn't one of ${STATUSES.join(", ")}`);
      const currencyText = r.text("Currency").toUpperCase();
      const currency = CURRENCY_CODES.find((c) => c === currencyText);
      if (currencyText && !currency) report(`Currency "${currencyText}" isn't supported`);
      const date = readDate(r.cell("Date"));
      if (date === null) report(`Date "${r.text("Date")}" isn't a date. Use 2026-12-25 or 25/12/2026`);
      const validUntil = readDate(r.cell("Valid Until"));
      if (validUntil === null) report(`Valid Until "${r.text("Valid Until")}" isn't a date. Use 2026-12-25 or 25/12/2026`);
      const installCharge = readNumber(r.cell("Installation Charge"));
      if (installCharge === null || (installCharge ?? 0) < 0) report(`Installation Charge "${r.text("Installation Charge")}" isn't an amount of 0 or more`);
      q = {
        clientId: null, customerId: customer?.id ?? null, client: customer?.name ?? client,
        date: date ?? today, validUntil: validUntil ?? today,
        status: status ?? "Draft", currency: currency ?? fallbackCurrency, installCharge: installCharge ?? 0, sections: [],
      };
      groups.set(key, q);
    }

    const product = products.find((p) => sku && same(p.sku, sku)) ?? products.find((p) => productName && same(p.name, productName));
    const kit = product || !sku ? undefined : kits.find((k) => same(k.sku, sku));
    if (!product && !kit) {
      report(sku || productName ? `"${sku || productName}" isn't a product or kit in the Master File` : "SKU and Product Name are both empty");
      continue;
    }

    const qty = readNumber(r.cell("Qty")) === undefined ? 1 : readNumber(r.cell("Qty"));
    const discount = readNumber(r.cell("Discount %")) === undefined ? 0 : readNumber(r.cell("Discount %"));
    const filePrice = readNumber(r.cell("Price"));
    if (qty == null) report(`Qty "${r.text("Qty")}" isn't a number`);
    if (discount == null) report(`Discount "${r.text("Discount %")}" isn't a number`);
    if (filePrice === null) report(`Price "${r.text("Price")}" isn't a number`);
    if (qty == null || discount == null || filePrice === null) continue;

    const masterPrice = product ? priceIn(product, q.currency) : kitPricing(kit!, byId, q.currency).kitPrice;
    const price = filePrice ?? masterPrice;
    const name = product?.name ?? kit!.name;
    if (price == null) { report(`${name} has no price in the file, and no ${q.currency} price in the Master File`); continue; }
    const problem = lineProblem({ qty, price, discount });
    if (problem) { report(`${name}: ${problem}`); continue; }

    const sectionName = r.text("Section") || "Items";
    let sec = q.sections.find((s) => s.name === sectionName);
    if (!sec) {
      sec = { id: crypto.randomUUID(), name: sectionName, items: [] } satisfies Section;
      q.sections.push(sec);
    }
    const line: QuoteItem = product
      ? { id: crypto.randomUUID(), productId: product.id, name: product.name, category: product.category, brand: product.brand, description: product.description || "", qty, price, discount }
      : kitQuoteLine(kit!, qty, byId, q.currency, crypto.randomUUID());
    sec.items.push({ ...line, price, discount });
  }
  return { quotes: [...groups.values()], problems };
}
