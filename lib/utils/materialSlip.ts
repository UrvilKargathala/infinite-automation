/**
 * Material slip maths: what one quote needs, product by product and section by section. Pure, no DB.
 * Kits count as the products inside them (the quote's own frozen copy). Stock figures come from stockStatus().
 * Self-check: node db/check-material-slip.mts
 */
import type { QuoteStatus, Section } from "@/types";

export interface SlipProduct { name: string; sku: string; brand: string }

export interface SlipStock {
  available: number; // from stockStatus(): can be negative when accepted orders are short
  incoming: number;  // still to arrive on issued vendor POs, for any order
}

export interface MaterialLine extends SlipProduct {
  /** The product id, or the line's name when the product was deleted from the Master File. */
  key: string;
  needed: number;
  /** Accepted order: units already taken from stock for it. Otherwise: units available now, not held for anyone. */
  stock: number;
  toOrder: number;
  /** Units of a short product already on their way from vendors. They may be for another order. */
  incoming: number;
}

export interface SectionLine extends SlipProduct {
  key: string;
  qty: number;
  /** The kits some or all of these units belong to, and how many units that is. */
  kits: string[];
  kitQty: number;
}

export interface MaterialSlip {
  lines: MaterialLine[];
  sections: { name: string; lines: SectionLine[] }[];
  totals: { needed: number; toOrder: number };
}

/** What GET /api/quotes/[id]/material-slip returns. */
export interface MaterialSlipData {
  number: string;
  client: string;
  phone: string;
  siteAddress: string;
  status: QuoteStatus;
  /** True for an accepted order whose units have been taken from stock; then `stock` means "taken for this order". */
  stockTaken: boolean;
  preparedBy: string;
  slip: MaterialSlip;
}

const byBrandAndName = (a: SlipProduct, b: SlipProduct) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name);

/**
 * `taken` = units taken from stock per product when the quote is an accepted order, or null when nothing was taken.
 * An accepted order must use it: its units have already left the shelf, so counting the shelf again would be wrong.
 */
export function materialSlip(
  sections: Section[],
  products: Map<number, SlipProduct>,
  stock: Map<number, SlipStock>,
  taken: Map<number, number> | null,
): MaterialSlip {
  const totals = new Map<string, { productId: number | null; qty: number; product: SlipProduct }>();

  const slipSections = sections.map((section) => {
    const here = new Map<string, SectionLine>();
    const add = (productId: number | null, fallback: SlipProduct, qty: number, kit?: string) => {
      const known = productId == null ? undefined : products.get(productId);
      const key = known ? String(productId) : `name:${fallback.name.trim().toLowerCase()}`;
      const product = known ?? fallback;
      const line = here.get(key) ?? { key, ...product, qty: 0, kits: [], kitQty: 0 };
      line.qty += qty;
      if (kit) {
        line.kitQty += qty;
        if (!line.kits.includes(kit)) line.kits.push(kit);
      }
      here.set(key, line);
      const total = totals.get(key) ?? { productId: known ? productId : null, qty: 0, product };
      total.qty += qty;
      totals.set(key, total);
    };
    for (const item of section.items) {
      if (item.components) item.components.forEach((c) => add(c.productId, { name: c.name, sku: c.sku, brand: "" }, c.qty * item.qty, item.name));
      else add(item.productId, { name: item.name, sku: "", brand: item.brand }, item.qty);
    }
    return { name: section.name, lines: [...here.values()] };
  });

  const lines = [...totals].map(([key, { productId, qty, product }]): MaterialLine => {
    const s = productId == null ? undefined : stock.get(productId);
    const has = taken ? (productId == null ? 0 : taken.get(productId) ?? 0) : Math.max(0, s?.available ?? 0);
    const toOrder = Math.max(0, qty - has);
    return { key, ...product, needed: qty, stock: has, toOrder, incoming: toOrder > 0 ? s?.incoming ?? 0 : 0 };
  }).sort(byBrandAndName);

  return {
    lines,
    sections: slipSections.filter((s) => s.lines.length > 0),
    totals: { needed: lines.reduce((n, l) => n + l.needed, 0), toOrder: lines.reduce((n, l) => n + l.toOrder, 0) },
  };
}
