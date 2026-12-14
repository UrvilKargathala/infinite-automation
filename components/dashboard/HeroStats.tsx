"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, CalendarDays, FilePlus2, Minus, Trophy } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Num } from "@/components/ui/Num";
import { formatMoneyCompact, type CurrencyCode } from "@/lib/utils/currency";
import { calcQuoteTotal } from "@/lib/utils/quote";
import { inMonth } from "@/lib/utils/dashboardMetrics";
import { CANCELLED, CANCELLED_COLOR, stagePhase } from "@/lib/utils/pipeline";
import type { PipelineStage, Project, Quote } from "@/types";

const dayStr = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

function Delta({ cur, prev, label }: { cur: number; prev: number; label: string }) {
  const Icon = cur > prev ? ArrowUpRight : cur < prev ? ArrowDownRight : Minus;
  const tone = cur > prev ? "bg-success/15 text-success" : cur < prev ? "bg-danger/15 text-danger" : "bg-text-primary/[0.06] text-text-secondary";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${tone}`}>
      <Icon size={12} /> <Num>{prev}</Num> {label}
    </span>
  );
}

const R = 38;
const C = 2 * Math.PI * R;

/**
 * Dashboard hero row: a gradient "won this month" card, quotes today / this month with a comparison chip,
 * and a CRM mix donut (records per stage, cancelled included) that draws in segment by segment.
 */
export function HeroStats({ projects, quotes, stages, currency }: { projects: Project[]; quotes: Quote[]; stages: PipelineStage[]; currency: CurrencyCode }) {
  const now = new Date();
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const quotesToday = quotes.filter((q) => q.date === dayStr()).length;
  const quotesYesterday = quotes.filter((q) => q.date === dayStr(-1)).length;
  const quotesMonth = quotes.filter((q) => inMonth(q.date, now.getMonth(), now.getFullYear())).length;
  const quotesPrevMonth = quotes.filter((q) => inMonth(q.date, prevMonth.getMonth(), prevMonth.getFullYear())).length;
  const won = quotes.filter((q) => q.status === "Accepted" && (q.currency ?? "INR") === currency);
  const wonMonth = won.filter((q) => inMonth(q.date, now.getMonth(), now.getFullYear()));
  const wonValue = wonMonth.reduce((s, q) => s + calcQuoteTotal(q).grandTotal, 0);
  const wonPrevValue = won
    .filter((q) => inMonth(q.date, prevMonth.getMonth(), prevMonth.getFullYear()))
    .reduce((s, q) => s + calcQuoteTotal(q).grandTotal, 0);

  const activeQuotes = quotes.filter((q) => q.status === "Draft" || q.status === "Sent").length;
  const activeRecords = projects.filter((p) => p.stage !== CANCELLED).length;
  const installedMonth = projects.filter((p) => stagePhase(stages, p.stage) === "done" && inMonth(p.lastStageChange, now.getMonth(), now.getFullYear())).length;

  const ordered = [...stages].sort((a, b) => a.position - b.position);
  const segments = [
    ...ordered.map((s) => ({ name: s.name, color: s.color, count: projects.filter((p) => p.stage === s.name).length })),
    { name: CANCELLED, color: CANCELLED_COLOR, count: projects.filter((p) => p.stage === CANCELLED).length },
  ].filter((s) => s.count > 0);
  const total = segments.reduce((s, x) => s + x.count, 0);
  let offset = 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr_1.5fr] gap-3 sm:gap-4 mt-6 mb-4">
      {/* Won this month */}
      <div className="rise-in relative overflow-hidden rounded-3xl p-5 bg-brand-gradient text-white shadow-lg">
        <div aria-hidden className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/15" />
        <div aria-hidden className="absolute -right-4 bottom-[-60px] w-32 h-32 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-2 text-sm text-white/85">
          <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center"><Trophy size={16} /></span>
          Won this month
        </div>
        <Num className="relative block text-4xl mt-4"><CountUp value={wonValue} format={(n) => formatMoneyCompact(n, currency)} /></Num>
        <div className="relative mt-2 text-xs text-white/80">
          <Num>{wonMonth.length}</Num> accepted quote{wonMonth.length === 1 ? "" : "s"} · last month {formatMoneyCompact(wonPrevValue, currency)}
        </div>
      </div>

      {[
        { label: "Quotes today", icon: FilePlus2, value: quotesToday, prev: quotesYesterday, prevLabel: "yesterday" },
        { label: "Quotes this month", icon: CalendarDays, value: quotesMonth, prev: quotesPrevMonth, prevLabel: "last month", note: `${activeQuotes} open (draft or sent)` },
      ].map((s: { label: string; icon: typeof FilePlus2; value: number; prev: number; prevLabel: string; note?: string }, i) => (
        <Link key={s.label} href="/quote" className="rise-in glass lift rounded-3xl p-5 flex flex-col" style={{ animationDelay: `${80 + i * 80}ms` }}>
          <div className="flex items-center gap-2 text-sm text-text-secondary">
            <span className="w-8 h-8 rounded-xl bg-brand-blue/10 text-brand-blue flex items-center justify-center"><s.icon size={16} /></span>
            {s.label}
          </div>
          <Num className="block text-4xl text-text-primary mt-4"><CountUp value={s.value} /></Num>
          {s.note && <div className="text-xs text-text-muted mt-1">{s.note}</div>}
          <div className="mt-auto pt-2"><Delta cur={s.value} prev={s.prev} label={s.prevLabel} /></div>
        </Link>
      ))}

      {/* CRM mix donut */}
      <Link href="/crm" className="rise-in glass lift rounded-3xl p-5 flex items-center gap-5" style={{ animationDelay: "240ms" }}>
        <div className="relative w-28 h-28 shrink-0">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle cx="50" cy="50" r={R} fill="none" strokeWidth="12" className="stroke-text-primary/[0.06]" />
            {segments.map((s, i) => {
              const len = (s.count / Math.max(1, total)) * C;
              const gap = segments.length > 1 ? 2 : 0;
              const el = (
                <circle
                  key={s.name}
                  cx="50" cy="50" r={R} fill="none" strokeWidth="12" stroke={s.color}
                  strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
                  transform={`rotate(${(offset / C) * 360} 50 50)`}
                  className="draw-in"
                  style={{ ["--len" as string]: `${len}`, animationDelay: `${300 + i * 120}ms` }}
                />
              );
              offset += len;
              return el;
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Num className="text-2xl text-text-primary"><CountUp value={total} /></Num>
            <span className="text-[10px] text-text-muted">records</span>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm text-text-secondary mb-2">CRM mix</div>
          {total === 0 ? (
            <p className="text-xs text-text-muted">No CRM records yet</p>
          ) : (
            <ul className="space-y-1.5">
              {segments.map((s) => (
                <li key={s.name} className="flex items-center gap-2 text-xs">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="flex-1 truncate text-text-primary">{s.name}</span>
                  <Num className="text-text-muted">{s.count}</Num>
                  <span className="w-9 text-right text-text-muted">{Math.round((s.count / total) * 100)}%</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 pt-2 border-t border-border/70 flex gap-3 text-[11px] text-text-secondary">
            <span><Num className="text-text-primary">{activeRecords}</Num> active</span>
            <span><Num className="text-text-primary">{installedMonth}</Num> installed this month</span>
          </div>
        </div>
      </Link>
    </div>
  );
}
