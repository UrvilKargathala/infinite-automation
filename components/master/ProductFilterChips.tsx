"use client";

import type { CurrencyCode } from "@/lib/utils/currency";

export type PriceFilter = "" | "set" | "missing";

interface Props {
  brands: string[];
  brand: string;
  onBrand: (brand: string) => void;
  /** Categories of the chosen brand; empty until a brand is chosen. */
  categories: string[];
  category: string;
  onCategory: (category: string) => void;
  price: PriceFilter;
  onPrice: (price: PriceFilter) => void;
  currency: CurrencyCode;
}

function ChipRow({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-start gap-3" role="group" aria-label={label}>
      <span className="w-16 shrink-0 pt-1.5 text-xs text-text-muted">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={`chip px-3 py-1 text-sm ${value === o.value ? "is-active" : ""}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Brand, category and price filters of the Master File. Categories appear once a brand is chosen. */
export function ProductFilterChips({ brands, brand, onBrand, categories, category, onCategory, price, onPrice, currency }: Props) {
  const named = (names: string[]) => [{ value: "", label: "All" }, ...names.map((n) => ({ value: n, label: n }))];
  return (
    <div className="flex flex-col gap-3 p-3 sm:px-4 border-b border-border">
      <ChipRow label="Brand" options={named(brands)} value={brand} onChange={onBrand} />
      {categories.length > 0 && <ChipRow label="Category" options={named(categories)} value={category} onChange={onCategory} />}
      <ChipRow
        label="Price"
        options={[{ value: "", label: "All" }, { value: "set", label: `Priced in ${currency}` }, { value: "missing", label: `Missing ${currency} price` }]}
        value={price}
        onChange={(v) => onPrice(v as PriceFilter)}
      />
    </div>
  );
}
