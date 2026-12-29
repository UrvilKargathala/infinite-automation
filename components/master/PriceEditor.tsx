"use client";

import { Select } from "@/components/ui/Select";
import { CURRENCIES, CURRENCY_CODES, type CurrencyCode } from "@/lib/utils/currency";
import { useCurrency } from "@/lib/hooks/useCurrency";

export type PriceTexts = Partial<Record<CurrencyCode, string>>;
/** The row at the bottom: a price typed but not added yet. No currency chosen = the first one still free. */
export interface PriceDraft { currency: CurrencyCode | null; value: string }
export const EMPTY_DRAFT: PriceDraft = { currency: null, value: "" };

/** Prices as text, plus the bottom row's currency. `all` includes a price that was typed but not added, so Save keeps it. */
export function usePriceRows(prices: PriceTexts, draft: PriceDraft) {
  // Start on the user's Settings currency and list it first; other currencies stay available.
  const myCurrency = useCurrency();
  const added = (Object.keys(prices) as CurrencyCode[]).filter((c) => prices[c] !== undefined && prices[c] !== "");
  const free = [myCurrency, ...CURRENCY_CODES.filter((c) => c !== myCurrency)].filter((c) => !added.includes(c));
  const current = draft.currency && free.includes(draft.currency) ? draft.currency : free[0];
  const typed = draft.value.trim() !== "" && !isNaN(Number(draft.value));
  const all: PriceTexts = typed && current ? { ...prices, [current]: draft.value } : prices;
  return { added, free, current, typed, all };
}

export function PriceEditor({ prices, onChange, draft, onDraft, inputClass }: {
  prices: PriceTexts;
  onChange: (p: PriceTexts) => void;
  draft: PriceDraft;
  onDraft: (d: PriceDraft) => void;
  inputClass: string;
}) {
  const { added, free, current, typed, all } = usePriceRows(prices, draft);

  function handleAdd() {
    if (!typed) return;
    onChange(all);
    onDraft(EMPTY_DRAFT);
  }

  function handleRemove(c: CurrencyCode) {
    const next = { ...prices };
    delete next[c];
    onChange(next);
  }

  return (
    <div className="space-y-2">
      {added.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {added.map((c) => (
            <div key={c} className="flex items-center gap-1.5 bg-surface-alt border border-border rounded-lg px-3 py-1.5">
              <span className="text-xs text-text-muted">{CURRENCIES[c].symbol}</span>
              <input
                type="number"
                aria-label={`${c} price`}
                className="w-20 bg-transparent text-sm text-text-primary focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                value={prices[c] ?? ""}
                onChange={(e) => onChange({ ...prices, [c]: e.target.value })}
              />
              <span className="text-xs text-text-muted">{c}</span>
              <button type="button" aria-label={`Remove ${c} price`} onClick={() => handleRemove(c)} className="text-text-muted hover:text-danger ml-1 text-sm leading-none">&times;</button>
            </div>
          ))}
        </div>
      )}
      {current && (
        <div className="flex items-center gap-2">
          <Select
            className={`${inputClass} !w-auto min-w-[120px]`}
            value={current}
            onChange={(e) => onDraft({ ...draft, currency: e.target.value as CurrencyCode })}
          >
            {free.map((c) => (
              <option key={c} value={c}>{c} ({CURRENCIES[c].symbol})</option>
            ))}
          </Select>
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-text-muted">{CURRENCIES[current].symbol}</span>
            <input
              className={`${inputClass} pl-9`}
              type="number"
              aria-label="New price"
              placeholder="Price"
              value={draft.value}
              onChange={(e) => onDraft({ currency: current, value: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAdd(); } }}
            />
          </div>
          <button
            type="button"
            onClick={handleAdd}
            disabled={!typed}
            className="px-3 py-2.5 rounded-lg text-sm text-white bg-brand-blue hover:bg-brand-blue/90 disabled:opacity-40 transition-colors shrink-0"
          >
            + Add
          </button>
        </div>
      )}
    </div>
  );
}
