import * as XLSX from "xlsx";
import { readNumber, readSheet, type ImportProblem } from "@/lib/utils/excelSheet";
import type { Kit, Product } from "@/types";

// One row per component: a kit with 3 products is 3 rows sharing its Kit SKU.
const HEADERS = ["Kit SKU", "Kit Name", "Description", "Discount %", "Product SKU", "Product Name", "Qty"];

/** Download kits as Excel. With no kits it's a blank template with the right columns. */
export function exportKits(kits: Kit[], productsById: Map<number, Product>): void {
  const rows: (string | number)[][] = [HEADERS];
  for (const k of kits) {
    for (const it of k.items) {
      const p = productsById.get(it.productId);
      rows.push([k.sku, k.name, k.description, k.discountPct, p?.sku ?? "", p?.name ?? "", it.qty]);
    }
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Kits");
  XLSX.writeFile(wb, kits.length ? "infinite_kits_export.xlsx" : "infinite_kits_template.xlsx");
}

export type ParsedKit = { sku: string; name: string; description: string; discountPct: number; items: { sku: string; qty: number }[] };

/**
 * Read the Kits sheet back into kits grouped by Kit SKU (the API matches Product SKUs to the Master File).
 * `problems` lists rows that can't be read; a kit missing one of its products must not be imported, so then none is.
 */
export function parseKits(buf: ArrayBuffer): { kits: ParsedKit[]; problems: ImportProblem[] } {
  const kits = new Map<string, ParsedKit>();
  const problems: ImportProblem[] = [];
  for (const r of readSheet(buf)) {
    const report = (message: string) => problems.push({ row: r.row, message });
    const sku = r.text("Kit SKU").toUpperCase();
    const productSku = r.text("Product SKU");
    const productName = r.text("Product Name");
    if (!sku && !productSku && !productName) continue; // a note, not a kit row
    if (!sku) { report("Kit SKU is empty"); continue; }
    if (!productSku) report(productName ? `"${productName}" has no Product SKU` : "Product SKU is empty");

    if (!kits.has(sku)) {
      const discount = readNumber(r.cell("Discount %"));
      if (discount === null || (discount !== undefined && (discount < 0 || discount > 100))) report(`Discount "${r.text("Discount %")}" must be a number from 0 to 100`);
      kits.set(sku, { sku, name: r.text("Kit Name"), description: r.text("Description"), discountPct: discount ?? 0, items: [] });
    }
    const qty = readNumber(r.cell("Qty")) === undefined ? 1 : readNumber(r.cell("Qty"));
    if (qty == null || !Number.isInteger(qty) || qty < 1) { report(`Qty "${r.text("Qty")}" must be a whole number, 1 or more`); continue; }
    kits.get(sku)!.items.push({ sku: productSku, qty });
  }
  return { kits: [...kits.values()], problems };
}
