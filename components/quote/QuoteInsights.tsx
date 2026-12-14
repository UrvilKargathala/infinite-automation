"use client";

import { Trophy } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Num } from "@/components/ui/Num";
import { calcQuoteTotal } from "@/lib/utils/quote";
import { formatMoneyCompact, type CurrencyCode } from "@/lib/utils/currency";
import type { Quote, QuoteStatus } from "@/types";

const STATUS: { status: QuoteStatus; bar: string; dot: string }[] = [
  { status: "Draft", bar: "bg-text-muted", dot: "bg-text-muted" },
  { status: "Sent", bar: "bg-brand-blue", dot: "bg-brand-blue" },
  { status: "Accepted", bar: "bg-success", dot: "bg-success" },
  { status: "Rejected", bar: "bg-danger", dot: "bg-danger" },
];
const R = 52;
const C = 2 * Math.PI * R;

/**
 * Quote page header: one bar split by status (click a part to filter the list) with each status's count and
 * value in the user's currency, and a win-rate ring (accepted ÷ accepted + rejected).
 */
export function QuoteInsights({ quotes, currency, active, onPick }: {
  quotes: Quote[];
  currency: CurrencyCode;
  active: string;
  onPick: (status: string) => void;
}) {
  const rows = STATUS.map((s) => {
    const list = quotes.filter((q) => q.status === s.status);
    const value = list.filter((q) => (q.currency ?? "INR") === currency).reduce((sum, q) => sum + calcQuoteTotal(q).grandTotal, 0);
    return { ...s, count: list.length, value };
  });
  const total = quotes.length;
  const won = rows[2].count;
  const lost = rows[3].count;
  const decided = won + lost;
  const rate = decided ? (won / decided) * 100 : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 mt-4">
      <div className="glass rounded-3xl p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg text-text-primary">Quotes by status</h2>
          {active && <button onClick={() => onPick("")} className="text-xs text-brand-blue hover:underline">Clear filter</button>}
        </div>
        <div className="flex h-10 gap-1 mt-4">
          {total === 0 ? (
            <div className="flex-1 rounded-full hatch" />
          ) : (
            rows.filter((r) => r.count > 0).map((r, i) => {
              const pct = (r.count / total) * 100;
              return (
                <button
                  key={r.status}
                  onClick={() => onPick(active === r.status ? "" : r.status)}
                  title={`Show ${r.status} quotes`}
                  className={`grow-x rounded-full text-xs text-white min-w-[32px] transition-opacity ${r.bar} ${active && active !== r.status ? "opacity-30" : "hover:opacity-90"}`}
                  style={{ width: `${pct}%`, animationDelay: `${i * 80}ms` }}
                >
                  {pct >= 8 && `${Math.round(pct)}%`}
                </button>
              );
            })
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          {rows.map((r, i) => (
            <button
              key={r.status}
              onClick={() => onPick(active === r.status ? "" : r.status)}
              className={`rise-in text-left rounded-2xl p-3 border transition-colors ${active === r.status ? "border-brand-blue bg-white/80" : "border-transparent bg-white/40 hover:bg-white/70"}`}
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <span className="flex items-center gap-1.5 text-xs text-text-secondary"><span className={`w-2 h-2 rounded-full ${r.dot}`} />{r.status}</span>
              <Num className="block text-2xl text-text-primary mt-1"><CountUp value={r.count} /></Num>
              <span className="text-xs text-text-muted"><CountUp value={r.value} format={(n) => formatMoneyCompact(n, currency)} /></span>
            </button>
          ))}
        </div>
      </div>

      <div className="glass rounded-3xl p-4 sm:p-6 flex flex-col items-center">
        <h2 className="self-start flex items-center gap-2 text-lg text-text-primary"><Trophy size={18} className="text-warning" /> Win rate</h2>
        <div className="relative w-36 h-36 mt-3">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
            <circle cx="60" cy="60" r={R} fill="none" strokeWidth="12" className="stroke-text-primary/[0.07]" />
            {rate > 0 && <circle
              cx="60" cy="60" r={R} fill="none" strokeWidth="12" strokeLinecap="round"
              className="stroke-success draw-in"
              strokeDasharray={`${(rate / 100) * C} ${C}`}
              style={{ ["--len" as string]: `${(rate / 100) * C}` }}
            />}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Num className="text-3xl text-text-primary"><CountUp value={rate} format={(n) => `${Math.round(n)}%`} /></Num>
            <span className="text-[11px] text-text-muted">won</span>
          </div>
        </div>
        <p className="text-xs text-text-secondary text-center mt-3">
          {decided ? <><Num>{won}</Num> accepted of <Num>{decided}</Num> decided</> : "No quote accepted or rejected yet"}
        </p>
      </div>
    </div>
  );
}
