"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Num } from "@/components/ui/Num";
import { NumberBox } from "@/components/ui/NumberBox";
import { Price } from "@/components/ui/Price";
import { Select } from "@/components/ui/Select";
import { useKits } from "@/lib/hooks/useKits";
import { useStock } from "@/lib/hooks/useStock";
import { useProductStore } from "@/lib/store/useProductStore";
import { priceIn, type CurrencyCode } from "@/lib/utils/currency";
import { kitQuoteLine } from "@/lib/utils/kits";
import { MAX_QTY } from "@/lib/utils/quote";
import { uid } from "@/lib/utils/uid";
import { KitPickerList } from "./KitPickerList";
import type { QuoteItem } from "@/types";

/** Picker value for the "Kits" choice in the category dropdown. */
const KITS = "__kits__";

const selectClass =
  "w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none transition-colors";

/** Adds lines to a quote section: category, then brand, then tick the products. `onCancel` shows a Cancel button. */
export function ProductPicker({ currency, onAdd, onCancel }: { currency: CurrencyCode; onAdd: (items: QuoteItem[]) => void; onCancel?: () => void }) {
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [selectedQty, setSelectedQty] = useState(() => new Map<number, number>());
  const [selectedKits, setSelectedKits] = useState(() => new Map<number, number>());
  const { kits } = useKits();
  const { byProduct: stock } = useStock();
  const products = useProductStore((s) => s.products);
  const categories = useProductStore((s) => s.categories)();
  const brandsByCategory = useProductStore((s) => s.brandsByCategory);
  const productsByBrandCategory = useProductStore((s) => s.productsByBrandCategory);
  const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const isKits = category === KITS;
  const brands = category && !isKits ? brandsByCategory(category) : [];
  const prods = category && brand ? productsByBrandCategory(brand, category).filter((p) => p.status === "Active") : [];
  const count = isKits ? selectedKits.size : selectedQty.size;

  function chooseCategory(next: string) {
    setCategory(next);
    setBrand("");
    setSelectedQty(new Map());
    setSelectedKits(new Map());
  }

  function toggle(id: number) {
    const next = new Map(selectedQty);
    if (next.has(id)) next.delete(id); else next.set(id, 1);
    setSelectedQty(next);
  }

  function handleAdd() {
    onAdd(isKits
      ? kits.filter((k) => selectedKits.has(k.id)).map((k) => kitQuoteLine(k, selectedKits.get(k.id) ?? 1, productsById, currency, uid()))
      : prods.filter((p) => selectedQty.has(p.id)).map((p) => ({
          id: uid(), productId: p.id, name: p.name, category: p.category, brand: p.brand, description: p.description,
          qty: selectedQty.get(p.id) ?? 1, price: priceIn(p, currency) ?? 0, discount: 0,
        })));
    chooseCategory("");
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="flex-1">
          <Select className={selectClass} value={category} onChange={(e) => chooseCategory(e.target.value)}>
            <option value="">Choose category</option>
            <option value={KITS}>Kits (product groups)</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>
        {!isKits && (
          <div className="flex-1">
            <Select className={`${selectClass} disabled:opacity-50`} value={brand} disabled={!category}
              onChange={(e) => { setBrand(e.target.value); setSelectedQty(new Map()); }}>
              <option value="">Choose brand</option>
              {brands.map((b) => <option key={b} value={b}>{b}</option>)}
            </Select>
          </div>
        )}
        <div className="flex gap-2">
          {onCancel && <Button variant="ghost" onClick={onCancel} className="shrink-0">Cancel</Button>}
          <Button icon={Plus} disabled={count === 0} onClick={handleAdd} className="flex-1 sm:flex-none justify-center">Add ({count})</Button>
        </div>
      </div>

      {isKits && <div className="mt-4"><KitPickerList currency={currency} selected={selectedKits} onChange={setSelectedKits} /></div>}
      {prods.length > 0 && (
        <div className="mt-4 border border-border rounded-xl p-3 bg-surface-alt max-h-56 overflow-y-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted uppercase tracking-wider">Select products</span>
            <button type="button" className="text-xs text-brand-blue hover:underline"
              onClick={() => setSelectedQty(selectedQty.size === prods.length ? new Map() : new Map(prods.map((p) => [p.id, selectedQty.get(p.id) ?? 1])))}>
              {selectedQty.size === prods.length ? "Deselect all" : "Select all"}
            </button>
          </div>
          <div className="space-y-1">
            {prods.map((p) => {
              const available = stock.get(p.id)?.available;
              const price = priceIn(p, currency);
              return (
                <label key={p.id} className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-white cursor-pointer transition-colors">
                  <input type="checkbox" checked={selectedQty.has(p.id)} onChange={() => toggle(p.id)}
                    className="w-4 h-4 rounded border-border text-brand-blue focus:ring-brand-blue accent-[#1C5FCC]" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-text-primary truncate">{p.name}</div>
                    {p.sku && <div className="text-xs text-text-muted font-numeric">{p.sku}</div>}
                  </div>
                  {available !== undefined && (
                    <span className={`text-xs shrink-0 ${available > 0 ? "text-text-muted" : "text-danger"}`}><Num>{Math.max(0, available)}</Num> available</span>
                  )}
                  {selectedQty.has(p.id) && category.includes("Controller") && (
                    <NumberBox whole min={1} max={MAX_QTY} value={selectedQty.get(p.id) ?? 1} label={`How many ${p.name}`}
                      onChange={(n) => setSelectedQty((prev) => new Map(prev).set(p.id, n))} className="w-14 text-center shrink-0" />
                  )}
                  {price == null
                    ? <span className="text-sm text-warning shrink-0">Not set</span>
                    : <Price value={price} currency={currency} className="text-sm text-text-primary shrink-0" />}
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
