import type { CurrencyCode } from "@/lib/utils/currency";
import type { Product } from "@/types";

// Product checks shared by the product form and the products API.

export const skuKey = (sku: string | null | undefined) => (sku ?? "").trim().toLowerCase();

/** A price can be missing or 0, never negative. */
export function priceError(prices: Partial<Record<CurrencyCode, number | null>>): string | null {
  const bad = Object.entries(prices).find(([, v]) => v != null && !(Number(v) >= 0));
  return bad ? `The ${bad[0]} price can't be less than 0` : null;
}

export function skuTakenMessage(sku: string, usedBy: string): string {
  return `SKU "${sku.trim()}" is already used by ${usedBy}`;
}

/** SKUs in an import that are already in the Master File, or repeat inside the file. */
export function repeatedSkus(items: Pick<Product, "sku">[], existing: Pick<Product, "sku">[]): string[] {
  const seen = new Set(existing.map((p) => skuKey(p.sku)));
  const repeated = new Map<string, string>();
  for (const { sku } of items) {
    const key = skuKey(sku);
    if (!key) continue;
    if (seen.has(key)) repeated.set(key, sku.trim());
    seen.add(key);
  }
  return [...repeated.values()];
}
