"use client";

import { useMemo } from "react";
import { useStock } from "@/lib/hooks/useStock";
import { useProductStore } from "@/lib/store/useProductStore";
import { quoteDemand, quoteStockWarnings, type QuoteStockWarning } from "@/lib/utils/inventory";
import type { Section } from "@/types";

export type NamedStockWarning = QuoteStockWarning & { name: string };

export interface NamedStockWarnings {
  short: NamedStockWarning[];
  belowMinimum: NamedStockWarning[];
}

const NONE: NamedStockWarnings = { short: [], belowMinimum: [] };

/** Products a quote would leave short or under their minimum level. Pass undefined when it won't take stock. */
export function useQuoteStockWarnings(sections: Section[] | undefined): NamedStockWarnings {
  const { byProduct } = useStock();
  const products = useProductStore((s) => s.products);

  return useMemo(() => {
    if (!sections || byProduct.size === 0) return NONE;
    // Names come from the quote's own lines until (or unless) the product list has them.
    const names = new Map<number, string>();
    for (const s of sections) for (const it of s.items) {
      if (it.components) it.components.forEach((c) => names.set(c.productId, c.name));
      else if (it.productId != null) names.set(it.productId, it.name);
    }
    products.forEach((p) => names.set(p.id, p.name));
    const named = (w: QuoteStockWarning) => ({ ...w, name: names.get(w.productId) ?? "Product" });
    const { short, belowMinimum } = quoteStockWarnings(quoteDemand(sections), byProduct);
    return { short: short.map(named), belowMinimum: belowMinimum.map(named) };
  }, [sections, byProduct, products]);
}
