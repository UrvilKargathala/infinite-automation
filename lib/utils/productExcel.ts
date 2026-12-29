import type { Product } from "@/types";
import { CURRENCY_CODES, type CurrencyCode } from "@/lib/utils/currency";
import { readNumber, readSheet, type ImportProblem } from "@/lib/utils/excelSheet";

function normalizeBrand(raw: string): string {
  let v = raw.trim();
  if (v.toLowerCase().startsWith("unifi ")) v = v.slice(6).trim();
  v = v.replace(/Alarams/g, "Alarms");
  return v;
}

function normalizeCategory(raw: string): string {
  let v = raw.trim();
  v = v.replace(/Garrage/g, "Garage");
  v = v.replace(/Contoller/g, "Controller");
  v = v.replace(/Conroller/g, "Controller");
  v = v.replace(/Alarams/g, "Alarms");
  return v;
}

export type ImportedProduct = Omit<Product, "id"> & { physicalStock: number; minBuffer: number };

/** Reads products from Excel, checking the whole file: `problems` lists every row to fix, and then nothing should be saved. */
export function parseProducts(buf: ArrayBuffer): { items: ImportedProduct[]; problems: ImportProblem[] } {
  const items: ImportedProduct[] = [];
  const problems: ImportProblem[] = [];
  for (const r of readSheet(buf)) {
    const name = r.text("Product Name");
    const brand = r.text("Product Group/Brand", "Brand");
    const sku = r.text("SKU");
    if (!name && !brand && !sku) continue; // a note or a heading, not a product
    const report = (message: string) => problems.push({ row: r.row, message: name ? `${name}: ${message}` : message });
    if (!name) report("Product Name is empty");
    if (!brand) report("Brand is empty");

    const prices: Partial<Record<CurrencyCode, number>> = {};
    const readPrice = (currency: CurrencyCode, ...headers: string[]) => {
      const n = readNumber(r.cell(...headers));
      if (n === null) report(`the ${currency} price "${r.text(...headers)}" isn't a number`);
      else if (n !== undefined && n < 0) report(`the ${currency} price can't be less than 0`);
      else if (n !== undefined) prices[currency] = n;
    };
    for (const c of CURRENCY_CODES) {
      if (c === "INR") readPrice(c, "Price (INR)", "Price ( INR )", "Price");
      else readPrice(c, `Price (${c})`, `Price ( ${c} )`);
    }
    const readUnits = (label: string, ...headers: string[]) => {
      const n = readNumber(r.cell(...headers));
      if (n === undefined) return 0;
      if (n === null || !Number.isInteger(n) || n < 0) { report(`${label} "${r.text(...headers)}" must be a whole number, 0 or more`); return 0; }
      return n;
    };
    items.push({
      name, sku, brand: normalizeBrand(brand),
      category: normalizeCategory(r.text("Product Category")),
      hsn: r.text("HSN Code"),
      description: r.text("Description"),
      price: prices.INR ?? null,
      prices,
      status: "Active",
      physicalStock: readUnits("Physical Stock", "Physical Stock", "Stock"),
      minBuffer: readUnits("Min Buffer", "Min Buffer"),
    });
  }
  return { items, problems };
}
