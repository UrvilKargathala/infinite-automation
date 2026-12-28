/**
 * Inventory maths — pure, no DB. Every screen (Master, order slip, reorder queue) and every
 * API route computes stock through these two functions so the numbers never disagree.
 */

/** Share of open-quote (Draft/Sent) demand that is pre-ordered when a reorder triggers. */
export const PIPELINE_FACTOR = 0.5;

export interface StockInputs {
  physical: number;  // units on the shelf
  allocated: number; // units accepted orders are still waiting for (what was in stock has already been taken)
  minBuffer: number; // safety floor from Master
  quoted: number;    // units on open (Draft/Sent) quotes
  incoming: number;  // units ordered on Issued / Partially Received POs, not yet received
}

export interface StockStatus extends StockInputs {
  available: number;     // physical - allocated; negative means confirmed orders exceed stock
  low: boolean;          // reorder trigger: available < minBuffer
  shortage: number;      // confirmed demand with no stock behind it
  bufferGap: number;     // units needed to bring available (floored at 0) back up to minBuffer
  pipelineShare: number; // quoted * PIPELINE_FACTOR
  suggested: number;     // whole units to order; 0 unless low
}

/**
 * Order Qty = (min - available) + quoted * 0.5 - incoming, rounded up, only when available < min.
 * (min - available) is split into shortage + bufferGap so the reorder queue can show the breakdown.
 */
export function stockStatus(i: StockInputs): StockStatus {
  const available = i.physical - i.allocated;
  const low = available < i.minBuffer;
  const shortage = Math.max(0, -available);
  const bufferGap = low ? i.minBuffer - Math.max(0, available) : 0;
  const pipelineShare = i.quoted * PIPELINE_FACTOR;
  const suggested = low ? Math.max(0, Math.ceil(shortage + bufferGap + pipelineShare - i.incoming)) : 0;
  return { ...i, available, low, shortage, bufferGap, pipelineShare, suggested };
}

/** Units of each product on a quote; a kit line counts as its components (component qty × line qty). */
export function quoteDemand(sections: { items: { productId: number | null; qty: number; components?: { productId: number; qty: number }[] }[] }[]): Map<number, number> {
  const need = new Map<number, number>();
  const add = (id: number, qty: number) => need.set(id, (need.get(id) ?? 0) + qty);
  for (const s of sections) for (const it of s.items) {
    if (it.components) it.components.forEach((c) => add(c.productId, c.qty * it.qty));
    else if (it.productId != null) add(it.productId, it.qty);
  }
  return need;
}

export interface QuoteStockWarning {
  productId: number;
  need: number;
  available: number; // never below 0
  left: number;      // available after this quote takes its units, never below 0
  minBuffer: number;
}

/**
 * What accepting a quote would do to stock. `short` = it needs more than is available; `belowMinimum` = there is
 * enough, but it leaves the product under its minimum level (products with no minimum are skipped).
 * A product is only ever in one list. Warnings only: neither stops a quote being accepted.
 */
export function quoteStockWarnings(
  need: Map<number, number>,
  byProduct: Map<number, Pick<StockStatus, "available" | "minBuffer">>,
): { short: QuoteStockWarning[]; belowMinimum: QuoteStockWarning[] } {
  const short: QuoteStockWarning[] = [];
  const belowMinimum: QuoteStockWarning[] = [];
  need.forEach((units, productId) => {
    if (units <= 0) return;
    const stock = byProduct.get(productId);
    const available = Math.max(0, stock?.available ?? 0);
    const minBuffer = stock?.minBuffer ?? 0;
    const row = { productId, need: units, available, left: Math.max(0, available - units), minBuffer };
    if (units > available) short.push(row);
    else if (minBuffer > 0 && row.left < minBuffer) belowMinimum.push(row);
  });
  return { short, belowMinimum };
}

export interface OutstandingLine {
  id: number;          // allocation id
  productId: number;
  outstanding: number; // qty - shippedQty
  createdAt: string;   // confirmation time; earlier confirmations are served first
}

export interface LineFulfilment {
  ready: number;       // can ship now
  backordered: number; // waiting on stock
}

/**
 * First-confirmed, first-served: each product's physical stock is handed to its outstanding
 * orders in the order they were accepted.
 */
export function splitReadyBackordered(
  lines: OutstandingLine[],
  physicalByProduct: Map<number, number>,
): Map<number, LineFulfilment> {
  const remaining = new Map(physicalByProduct);
  const result = new Map<number, LineFulfilment>();
  const ordered = [...lines].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  for (const line of ordered) {
    const left = Math.max(0, remaining.get(line.productId) ?? 0);
    const ready = Math.min(line.outstanding, left);
    remaining.set(line.productId, left - ready);
    result.set(line.id, { ready, backordered: line.outstanding - ready });
  }
  return result;
}

/** What a stock row means to a person, worst first. Display only — reordering still runs on `low`. */
export type StockLevel = "out" | "low" | "unset" | "ok";

export const STOCK_LEVEL_LABEL: Record<StockLevel, string> = {
  out: "Out of stock",
  low: "Running low",
  unset: "No minimum set",
  ok: "OK",
};

/**
 * out   = nothing available to sell (0 or less — negative means confirmed orders exceed stock)
 * low   = available but under the minimum level (these are in the Reorder queue)
 * unset = has stock but no minimum level, so it will never be suggested for reorder
 * ok    = at or above its minimum level
 */
export function stockLevel(s: Pick<StockStatus, "available" | "low" | "minBuffer"> | undefined): StockLevel {
  if (!s || s.available <= 0) return "out";
  if (s.low) return "low";
  if (s.minBuffer <= 0) return "unset";
  return "ok";
}
