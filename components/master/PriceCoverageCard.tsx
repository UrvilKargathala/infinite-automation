"use client";

import { AlertCircle, CheckCircle2, Filter } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Num } from "@/components/ui/Num";
import { priceIn, type CurrencyCode } from "@/lib/utils/currency";
import type { Product } from "@/types";

/**
 * How much of the catalogue has a price in the user's currency, which brands are missing the most, and one-click
 * filters to list exactly those products.
 */
export function PriceCoverageCard({ products, currency, onShowMissing }: {
  products: Product[];
  currency: CurrencyCode;
  /** Filter the table to products with no price; pass a brand to narrow it to that brand. */
  onShowMissing: (brand?: string) => void;
}) {
  const missing = products.filter((p) => priceIn(p, currency) == null);
  const priced = products.length - missing.length;
  const pct = products.length ? (priced / products.length) * 100 : 100;
  const byBrand = [...missing.reduce((m, p) => m.set(p.brand, (m.get(p.brand) ?? 0) + 1), new Map<string, number>())]
    .map(([brand, count]) => ({ brand, count, total: products.filter((p) => p.brand === brand).length }))
    .sort((a, b) => b.count - a.count);

  if (missing.length === 0) {
    return (
      <div className="glass rounded-3xl p-4 sm:p-6 mt-4 flex items-center gap-3 text-sm text-text-secondary">
        <CheckCircle2 size={18} className="text-success" /> Every product has a {currency} price.
      </div>
    );
  }

  return (
    <div className="rounded-3xl p-4 sm:p-6 mt-4 bg-warning/10 border border-warning/25 backdrop-blur-xl grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
      <div className="rise-in">
        <h2 className="flex items-center gap-2 text-lg text-text-primary"><AlertCircle size={18} className="text-warning" /> Missing {currency} price</h2>
        <div className="flex items-end gap-2 mt-3">
          <Num className="text-5xl text-text-primary"><CountUp value={missing.length} /></Num>
          <span className="text-sm text-text-secondary pb-2">of <Num>{products.length}</Num> products</span>
        </div>
        <p className="text-xs text-text-muted mt-1">Quotes can&apos;t price these until they have a {currency} price.</p>

        <div className="mt-4">
          <div className="flex justify-between text-xs text-text-secondary mb-1.5">
            <span>Priced</span>
            <Num><CountUp value={pct} format={(n) => `${Math.round(n)}%`} /></Num>
          </div>
          <div className="h-3 rounded-full overflow-hidden hatch">
            <div className="grow-x h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <button
          onClick={() => onShowMissing()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-warning px-4 py-2 text-sm text-white hover:opacity-90 transition-opacity"
        >
          <Filter size={14} /> Show products missing a price
        </button>
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-wider text-text-muted mb-3">Missing by brand: click to list</div>
        <div className="space-y-2.5">
          {byBrand.map((b, i) => (
            <button
              key={b.brand}
              onClick={() => onShowMissing(b.brand)}
              className="rise-in w-full flex items-center gap-3 text-left group"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <span className="w-36 shrink-0 text-sm text-text-primary truncate group-hover:text-brand-blue">{b.brand}</span>
              <div className="flex-1 h-2.5 rounded-full bg-white/70 overflow-hidden">
                <div className="grow-x h-full rounded-full bg-warning" style={{ width: `${(b.count / b.total) * 100}%`, animationDelay: `${150 + i * 70}ms` }} />
              </div>
              <span className="w-20 shrink-0 text-right text-xs text-text-secondary"><Num>{b.count}</Num> / <Num>{b.total}</Num></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
