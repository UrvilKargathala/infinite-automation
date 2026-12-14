"use client";

import Link from "next/link";
import { ArrowUpRight, Route, XCircle } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { CountUp } from "@/components/ui/CountUp";
import { Num } from "@/components/ui/Num";
import { CANCELLED, stagePhase } from "@/lib/utils/pipeline";
import type { PipelineStage, Project } from "@/types";

/**
 * "Pipeline journey": the CRM stages as stops on one track. Each stop is a ring sized by how many records sit
 * there, with those customers' avatars underneath; the track fills up to the furthest stage that has records.
 * Cancelled records hang off the end as their own chip.
 */
export function CrmFlowCard({ projects, stages }: { projects: Project[]; stages: PipelineStage[] }) {
  const ordered = [...stages].sort((a, b) => a.position - b.position);
  const live = projects.filter((p) => p.stage !== CANCELLED);
  const cancelled = projects.length - live.length;
  const stops = ordered.map((s) => ({ ...s, records: live.filter((p) => p.stage === s.name) }));
  const max = Math.max(1, ...stops.map((s) => s.records.length));
  const furthest = stops.reduce((acc, s, i) => (s.records.length ? i : acc), -1);
  const fillPct = stops.length > 1 && furthest > 0 ? (furthest / (stops.length - 1)) * 100 : 0;
  const delivery = live.filter((p) => stagePhase(stages, p.stage) === "delivery").length;
  const done = live.filter((p) => stagePhase(stages, p.stage) === "done").length;

  return (
    <div className="glass lift rounded-3xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-2xl bg-brand-blue/10 text-brand-blue flex items-center justify-center"><Route size={18} /></span>
          <div>
            <h2 className="text-lg text-text-primary">Pipeline journey</h2>
            <p className="text-xs text-text-muted">Every active record on its way to install</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {[
            { label: "active", value: live.length, cls: "bg-brand-blue/10 text-brand-blue" },
            { label: "in delivery", value: delivery, cls: "bg-purple/10 text-purple" },
            { label: "installed", value: done, cls: "bg-success/10 text-success" },
          ].map((s) => (
            <span key={s.label} className={`rise-in px-3 py-1.5 rounded-full text-xs ${s.cls}`}>
              <Num className="text-sm"><CountUp value={s.value} /></Num> {s.label}
            </span>
          ))}
          <Link href="/crm" className="ml-1 w-8 h-8 rounded-full bg-white/70 border border-border flex items-center justify-center text-text-secondary hover:text-brand-blue" aria-label="Open CRM">
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="text-sm text-text-muted py-12 text-center">No CRM records yet</div>
      ) : (
        <div className="mt-8 overflow-x-auto scroll-hover pb-2">
          <div className="relative min-w-[720px]" style={{ ["--n" as string]: stops.length }}>
            {/* Track: grey base, coloured fill up to the furthest occupied stop. */}
            <div className="absolute top-[30px] h-1.5 rounded-full bg-text-primary/[0.07]" style={{ left: `calc(50% / var(--n))`, right: `calc(50% / var(--n))` }}>
              <div className="grow-x h-full rounded-full bg-gradient-to-r from-brand-blue via-purple to-success" style={{ width: `${fillPct}%` }} />
            </div>

            <div className="relative grid" style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}>
              {stops.map((s, i) => {
                const n = s.records.length;
                const size = n ? 40 + (n / max) * 24 : 28;
                return (
                  <Link key={s.id} href="/crm" className="rise-in group flex flex-col items-center text-center px-1" style={{ animationDelay: `${i * 90}ms` }}>
                    <div className="h-[64px] flex items-center justify-center">
                      <div
                        className={`rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${n ? "text-white shadow-lg" : "bg-white border-2 border-border text-text-muted"}`}
                        style={n ? { width: size, height: size, backgroundColor: s.color, boxShadow: `0 0 0 6px ${s.color}22, 0 8px 20px ${s.color}55` } : { width: size, height: size }}
                      >
                        <Num className={n ? "text-base" : "text-xs"}>{n}</Num>
                      </div>
                    </div>
                    <span className={`mt-2 text-xs leading-tight ${n ? "text-text-primary" : "text-text-muted"}`}>{s.name}</span>
                    <div className="mt-2 flex -space-x-2 h-6">
                      {s.records.slice(0, 3).map((p) => (
                        <span key={p.id} title={p.customerName} className="ring-2 ring-white rounded-full"><Avatar name={p.customerName} size="xs" /></span>
                      ))}
                      {n > 3 && <span className="w-6 h-6 rounded-full ring-2 ring-white bg-text-primary/10 text-[10px] flex items-center justify-center text-text-secondary">+{n - 3}</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {cancelled > 0 && (
        <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-danger/10 text-danger text-xs">
          <XCircle size={14} /> <Num>{cancelled}</Num> cancelled — off the track
        </div>
      )}
    </div>
  );
}
