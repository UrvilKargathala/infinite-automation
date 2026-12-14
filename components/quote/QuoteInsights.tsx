"use client";

import { Trophy } from "lucide-react";
import { QuoteFollowUps } from "./QuoteFollowUps";
import { CountUp } from "@/components/ui/CountUp";
import { Num } from "@/components/ui/Num";
import { calcQuoteTotal } from "@/lib/utils/quote";
import { formatMoneyCompact, type CurrencyCode } from "@/lib/utils/currency";
import type { Quote, QuoteStatus } from "@/types";

/** Money split: open (Draft + Sent) vs won vs lost. `pick` = the status filter a click applies. */
const GROUPS: { key: string; label: string; hint: string; statuses: QuoteStatus[]; bar: string; dot: string; pick: string }[] = [
  { key: "open", label: "Open value", hint: "Draft + Sent, still to win", statuses: ["Draft", "Sent"], bar: "bg-brand-blue", dot: "bg-brand-blue", pick: "Sent" },
  { key: "won", label: "Won value", hint: "Accepted quotes", statuses: ["Accepted"], bar: "bg-success", dot: "bg-success", pick: "Accepted" },
  { key: "lost", label: "Lost value", hint: "Rejected quotes", statuses: ["Rejected"], bar: "bg-danger", dot: "bg-danger", pick: "Rejected" },
];
const R = 52;
const C = 2 * Math.PI * R;

/**
 * Quote page header: quote value split open / won / lost (click to filter), a follow-up list, and a win-rate ring.
 * value in the user's currency, and a win-rate ring (accepted ÷ accepted + rejected).
 */
export function QuoteInsights({ quotes, currency, active, onPick, onOpen }: {
  quotes: Quote[];
  currency: CurrencyCode;
  active: string;
  onPick: (status: string) => void;
  onOpen: (q: Quote) => void;
}) {
  const mine = quotes.filter((q) => (q.currency ?? "INR") === currency);
  const totalOf = (q: Quote) => calcQuoteTotal(q).grandTotal;
  const groups = GROUPS.map((g) => {
    const list = mine.filter((q) => g.statuses.includes(q.status));
    return { ...g, count: list.length, value: list.reduce((s, q) => s + totalOf(q), 0) };
  });
  const allValue = groups.reduce((s, g) => s + g.value, 0);
  const others = quotes.length - mine.length;
  const won = quotes.filter((q) => q.status === "Accepted").length;
  const decided = won + quotes.filter((q) => q.status === "Rejected").length;
  const rate = decided ? (won / decided) * 100 : 0;
  const avg = mine.length ? mine.reduce((s, q) => s + totalOf(q), 0) / mine.length : 0;
  const money = (n: number) => formatMoneyCompact(n, currency);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 mt-4">
      <div className="glass rounded-3xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg text-text-primary">Where the money is</h2>
            <p className="text-xs text-text-muted mt-0.5">
              Quote value in {currency}{others > 0 && <> · {others} quote{others > 1 ? "s" : ""} in other currencies not added</>}
            </p>
          </div>
          {active && <button onClick={() => onPick("")} className="text-xs text-brand-blue hover:underline">Clear filter</button>}
        </div>

        <div className="flex h-3 gap-1 mt-4 rounded-full overflow-hidden">
          {allValue === 0 ? <div className="flex-1 rounded-full hatch" /> : groups.filter((g) => g.value > 0).map((g, i) => (
            <div key={g.key} className={`grow-x rounded-full ${g.bar}`} style={{ width: `${(g.value / allValue) * 100}%`, animationDelay: `${i * 80}ms` }} />
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          {groups.map((g, i) => (
            <button
              key={g.key}
              onClick={() => onPick(active === g.pick ? "" : g.pick)}
              title={`Filter list: ${g.pick}`}
              className={`rise-in text-left rounded-2xl p-3 border transition-colors ${active === g.pick ? "border-brand-blue bg-white/80" : "border-transparent bg-white/40 hover:bg-white/70"}`}
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <span className="flex items-center gap-1.5 text-xs text-text-secondary"><span className={`w-2 h-2 rounded-full ${g.dot}`} />{g.label}</span>
              <Num className="block text-2xl text-text-primary mt-1"><CountUp value={g.value} format={money} /></Num>
              <span className="text-[11px] text-text-muted">{g.hint} · <Num>{g.count}</Num></span>
            </button>
          ))}
        </div>

        <QuoteFollowUps quotes={quotes} onOpen={onOpen} onPick={onPick} />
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
        <div className="w-full mt-auto pt-4 border-t border-border/60 flex items-center justify-between text-xs">
          <span className="text-text-secondary">Average quote</span>
          <Num className="text-text-primary">{avg ? money(avg) : "—"}</Num>
        </div>
      </div>
    </div>
  );
}
