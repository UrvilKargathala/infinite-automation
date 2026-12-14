"use client";

import { useEffect } from "react";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useQuoteStore } from "@/lib/store/useQuoteStore";
import { useProductStore } from "@/lib/store/useProductStore";
import { useComplaints } from "@/lib/hooks/useComplaints";
import { usePipelineStages } from "@/lib/hooks/usePipelineStages";
import { useCurrency } from "@/lib/hooks/useCurrency";
import { Sparkles, X } from "lucide-react";
import { inMonth, daysUntil } from "@/lib/utils/dashboardMetrics";
import { priceIn, type CurrencyCode } from "@/lib/utils/currency";
import { CANCELLED, stagePhase } from "@/lib/utils/pipeline";
import type { Complaint, PipelineStage, Product, Project, Quote } from "@/types";

/** "a USD price" but "an INR price" — the article follows how the code's first letter is said. */
const article = (code: string) => ("AEFHILMNORSX".includes(code[0]) ? "an" : "a");

type Tone = "good" | "bad" | "warn";
const TONE: Record<Tone, string> = { good: "text-success", bad: "text-danger", warn: "text-warning" };

/** A figure in the summary: darker and a step larger than the prose (we don't fake bold), coloured only when it needs attention or is good news. */
function N({ tone, children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`text-base ${tone ? TONE[tone] : "text-text-primary"}`}>{children}</span>;
}

const plural = (n: number, word: string, tone?: Tone) => (
  <><N tone={tone}>{n}</N> {word}{n === 1 ? "" : "s"}</>
);

/** Plain-language snapshot of CRM, complaints, quotes and catalogue gaps, one sentence per topic. */
function buildSentences({ projects, stages, complaints, quotes, products, currency }: {
  projects: Project[];
  stages: PipelineStage[];
  complaints: Complaint[];
  quotes: Quote[];
  products: Product[];
  currency: CurrencyCode;
}): React.ReactNode[] {
  const now = new Date();
  const m = now.getMonth();
  const y = now.getFullYear();
  const prev = new Date(y, m - 1, 1);
  const sentences: React.ReactNode[] = [];

  // CRM
  const live = projects.filter((p) => p.stage !== CANCELLED);
  const newThisMonth = live.filter((p) => inMonth(p.createdAt, m, y)).length;
  const atLast = live.filter((p) => stagePhase(stages, p.stage) === "done").length;
  sentences.push(<>{plural(live.length, "active CRM record")} — <N tone={newThisMonth > 0 ? "good" : undefined}>{newThisMonth}</N> new this month, <N>{atLast}</N> installed.</>);

  // Complaints
  const pending = complaints.filter((c) => c.status === "Pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (pending.length === 0) sentences.push(<span className="text-success">No pending complaints.</span>);
  else {
    const oldest = pending[0];
    const age = Math.max(0, Math.floor((now.getTime() - new Date(oldest.createdAt).getTime()) / 86400000));
    sentences.push(<>{plural(pending.length, "pending complaint", "bad")}; oldest is {oldest.customerName} ({oldest.number}, {age === 0 ? "today" : `${age}d`}{oldest.engineerName ? `, ${oldest.engineerName}` : ""}).</>);
  }

  // Quotes
  const qThis = quotes.filter((q) => inMonth(q.date, m, y));
  const qPrev = quotes.filter((q) => inMonth(q.date, prev.getMonth(), prev.getFullYear()));
  if (qThis.length || qPrev.length) {
    const diff = qThis.length - qPrev.length;
    const trend = diff > 0 ? `up from ${qPrev.length}` : diff < 0 ? `down from ${qPrev.length}` : "same as last month";
    const accepted = qThis.filter((q) => q.status === "Accepted").length;
    sentences.push(<>{plural(qThis.length, "quote")} created this month ({trend}), <N tone={accepted > 0 ? "good" : undefined}>{accepted}</N> accepted.</>);
  }

  // Expired vs expiring — different actions, so counted separately
  const open = quotes.filter((q) => q.status === "Draft" || q.status === "Sent").map((q) => ({ q, d: daysUntil(q.validUntil) }));
  const expired = open.filter((x) => x.d < 0).sort((a, b) => a.d - b.d);
  const soon = open.filter((x) => x.d >= 0 && x.d <= 7).sort((a, b) => a.d - b.d);
  if (expired.length) {
    const o = expired[0];
    sentences.push(<>{plural(expired.length, "quote", "bad")} <span className="text-danger">expired without an answer</span> — oldest {o.q.client} ({o.q.number}), <N tone="bad">{Math.abs(o.d)}d</N> ago.</>);
  }
  if (soon.length) {
    const n = soon[0];
    sentences.push(<><N tone="warn">{soon.length}</N> <span className="text-warning">expiring this week</span> — next is {n.q.client} ({n.q.number}) {n.d === 0 ? "today" : <>in <N>{n.d}d</N></>}.</>);
  }

  // Catalogue
  const missing = products.filter((p) => priceIn(p, currency) == null).length;
  if (missing > 0) sentences.push(<>{plural(missing, "product", "warn")} in Master File still <span className="text-warning">missing {article(currency)} {currency} price</span>.</>);

  return sentences;
}

/** Header "Insights" panel: the business snapshot, opened from the sparkle button beside Search. */
export function InsightsPanel({ onClose }: { onClose: () => void }) {
  const projects = useProjectStore((st) => st.projects);
  const quotes = useQuoteStore((st) => st.quotes);
  const products = useProductStore((st) => st.products);
  const { complaints } = useComplaints();
  const { stages } = usePipelineStages();
  const currency = useCurrency();
  const sentences = buildSentences({ projects, stages, complaints, quotes, products, currency });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden />
      <div className="rise-in absolute right-0 mt-2 w-[min(92vw,460px)] glass-pop rounded-3xl p-5 z-50">
        <div className="flex items-center justify-between mb-3">
          <h2 className="flex items-center gap-2 text-lg text-text-primary">
            <span className="w-7 h-7 rounded-full bg-brand-gradient grid place-items-center"><Sparkles size={14} className="text-white" /></span>
            Business insights
          </h2>
          <button onClick={onClose} aria-label="Close insights" className="w-7 h-7 rounded-full grid place-items-center text-text-muted hover:text-text-primary hover:bg-white/70"><X size={15} /></button>
        </div>
        <ul className="space-y-2.5">
          {sentences.map((s, i) => (
            <li key={i} className="rise-in flex gap-2.5 text-sm text-text-secondary leading-relaxed" style={{ animationDelay: `${i * 60}ms` }}>
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-brand-blue shrink-0" />
              <span>{s}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
