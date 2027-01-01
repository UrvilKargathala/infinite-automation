"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { NumberBox } from "@/components/ui/NumberBox";
import { Price } from "@/components/ui/Price";
import { INSTALL_CHARGE_LABEL } from "@/lib/utils/quote";
import type { CurrencyCode } from "@/lib/utils/currency";

/** The charge line above the Grand Total: a written amount that becomes a box when clicked. 0 means no charge. */
export function InstallChargeRow({ value, currency, editable, onChange }: {
  value: number;
  currency: CurrencyCode;
  editable: boolean;
  onChange: (charge: number) => void;
}) {
  const [typing, setTyping] = useState(false);
  const box = useRef<HTMLSpanElement>(null);

  // Ready to type at once; the box selects its number when focused.
  useEffect(() => {
    if (typing) box.current?.querySelector("input")?.focus();
  }, [typing]);

  if (!editable && !value) return null;
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-text-secondary">
      <span>{INSTALL_CHARGE_LABEL}</span>
      {!editable ? (
        <Price value={value} currency={currency} className="text-text-primary" />
      ) : typing ? (
        <span ref={box} onBlur={() => setTyping(false)} onKeyDown={(e) => { if (e.key === "Enter") setTyping(false); }}>
          <NumberBox value={value} onChange={onChange} label={INSTALL_CHARGE_LABEL} className="w-28 text-right text-text-primary" />
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setTyping(true)}
          title="Click to change"
          aria-label={`Change the ${INSTALL_CHARGE_LABEL.toLowerCase()}`}
          className="inline-flex items-center gap-1.5 shrink-0 text-text-primary hover:text-brand-blue transition-colors"
        >
          <Pencil size={13} className="text-text-muted" />
          <Price value={value} currency={currency} />
        </button>
      )}
    </div>
  );
}
