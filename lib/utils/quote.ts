import type { Quote, QuoteItem, Section } from "@/types";
import { getTaxConfig, isCurrencyCode, type CurrencyCode } from "@/lib/utils/currency";
import { isISODate } from "@/lib/utils/isoDate";

export function generateQuoteNumber(seq: number): string {
  const year = new Date().getFullYear();
  return `IA-Q-${year}-${String(seq).padStart(3, "0")}`;
}

export const EMPTY_QUOTE_MESSAGE = "Add at least one product or kit before saving the quote";

export function hasItems(sections: Section[] | undefined): boolean {
  return !!sections?.some((s) => s.items.length > 0);
}

const QUOTE_STATUSES: string[] = ["Draft", "Sent", "Accepted", "Rejected"];
export const MAX_QTY = 1_000_000;

/** What's wrong with a line's numbers, or null. Used by the quote form, the API and the Excel import. */
export function lineProblem(item: Pick<QuoteItem, "qty" | "price" | "discount">): string | null {
  if (typeof item.price !== "number" || !Number.isFinite(item.price) || item.price < 0) return "the price can't be less than 0";
  if (!Number.isInteger(item.qty) || item.qty < 1) return "the quantity must be a whole number, 1 or more";
  if (item.qty > MAX_QTY) return "the quantity is too large";
  if (typeof item.discount !== "number" || !(item.discount >= 0 && item.discount <= 100)) return "the discount must be between 0 and 100%";
  return null;
}

/** The first thing wrong with a quote, checking only the fields present, or null when it can be saved. */
export function quoteProblem(q: Partial<Quote>): string | null {
  if (q.sections !== undefined) {
    if (!hasItems(q.sections)) return EMPTY_QUOTE_MESSAGE;
    for (const item of q.sections.flatMap((s) => s.items)) {
      const problem = lineProblem(item) ?? (item.components?.some((c) => !Number.isInteger(c.qty) || c.qty < 1) ? "the kit has a product with no quantity" : null);
      if (problem) return `${item.name || "A line"}: ${problem}`;
    }
  }
  if (q.date !== undefined && !isISODate(q.date)) return "Choose a valid quote date";
  if (q.validUntil !== undefined && !isISODate(q.validUntil)) return "Choose a valid Valid Until date";
  if (q.status !== undefined && !QUOTE_STATUSES.includes(q.status)) return `Unknown status "${q.status}"`;
  if (q.currency !== undefined && !isCurrencyCode(q.currency)) return "Unsupported currency";
  return null;
}

export function calcLineTotal(qty: number, price: number, discount: number): number {
  return qty * price * (1 - discount / 100);
}

export function calcSectionSubtotal(section: Section): number {
  return section.items.reduce((s, i) => s + calcLineTotal(i.qty, i.price, i.discount), 0);
}

export function calcQuoteTotal(quote: Quote): { subtotal: number; tax: number; taxLabel: string; taxRate: number; grandTotal: number } {
  const subtotal = quote.sections.reduce((s, sec) => s + calcSectionSubtotal(sec), 0);
  const { label: taxLabel, rate: taxRate } = getTaxConfig(quote.currency ?? "INR" as CurrencyCode);
  const tax = subtotal * taxRate;
  return { subtotal, tax, taxLabel, taxRate, grandTotal: subtotal + tax };
}
