"use client";

import Link from "next/link";
import { BellRing, CheckCircle2 } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Num } from "@/components/ui/Num";
import { Avatar } from "@/components/ui/Avatar";
import { formatMoneyCompact, type CurrencyCode } from "@/lib/utils/currency";
import { computeFollowUps, FOLLOW_UP_MIN_DAYS } from "@/lib/utils/dashboardMetrics";
import type { PipelineStage, Project, Quote } from "@/types";

/** CRM records whose stage hasn't moved in a week or more: value at stake, how stale, and who to chase. */
export function FollowUpsCard({ projects, quotes, stages, currency }: { projects: Project[]; quotes: Quote[]; stages: PipelineStage[]; currency: CurrencyCode }) {
  const { items, buckets, stuckValue } = computeFollowUps(projects, quotes, stages, currency);
  const maxBucket = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <div className="rounded-3xl p-4 sm:p-6 bg-warning/15 border border-warning/25 backdrop-blur-xl lift">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg text-text-primary">
          <BellRing size={18} className="text-warning" /> Follow-ups
          <Num className="text-xs px-2 py-0.5 rounded-full bg-white/70 text-text-secondary">{items.length}</Num>
        </h2>
        <Link href="/crm" className="text-xs text-brand-blue hover:underline">Open CRM</Link>
      </div>

      {items.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-text-muted py-8"><CheckCircle2 size={16} className="text-success" /> Every open record moved in the last {FOLLOW_UP_MIN_DAYS} days</div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center">
            <div className="rise-in">
              <Num className="block text-4xl text-text-primary"><CountUp value={stuckValue} format={(n) => formatMoneyCompact(n, currency)} /></Num>
              <span className="text-xs text-text-secondary">in quotes on records idle {FOLLOW_UP_MIN_DAYS}+ days</span>
            </div>
            <div className="rounded-2xl bg-white/60 p-3 space-y-2">
              {buckets.map((b, i) => (
                <div key={b.label} className="flex items-center gap-3 text-xs">
                  <span className="w-12 text-text-secondary shrink-0">{b.label}</span>
                  <div className="flex-1 h-2 rounded-full bg-text-primary/[0.06] overflow-hidden">
                    {b.count > 0 && (
                      <div className={`grow-x h-full rounded-full ${b.min >= 90 ? "bg-danger" : "bg-warning"}`} style={{ width: `${(b.count / maxBucket) * 100}%`, animationDelay: `${i * 90}ms` }} />
                    )}
                  </div>
                  <Num className="w-6 text-right text-text-primary">{b.count}</Num>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.slice(0, 6).map((f, i) => (
              <div key={f.project.id} className="rise-in flex items-center gap-3 rounded-2xl bg-white/70 p-2.5" style={{ animationDelay: `${150 + i * 60}ms` }}>
                <Avatar name={f.project.customerName} size="xs" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-text-primary truncate">{f.project.customerName}</div>
                  <div className="text-xs truncate">
                    <span className={f.idleDays >= 30 ? "text-danger" : "text-warning"}><Num>{f.idleDays}</Num>d idle</span>
                    <span className="text-text-muted"> · {f.project.stage}{f.value != null ? ` · ${formatMoneyCompact(f.value, currency)}` : ""}</span>
                  </div>
                </div>
                <Link href={`/crm?open=${f.project.id}`} className="shrink-0 text-xs px-2.5 py-1 rounded-lg border border-border bg-white text-text-primary hover:border-brand-blue hover:text-brand-blue transition-colors">
                  Follow up
                </Link>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
