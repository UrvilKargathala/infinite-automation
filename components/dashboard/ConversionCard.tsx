"use client";

import Link from "next/link";
import { Target } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Num } from "@/components/ui/Num";
import { computeConversion } from "@/lib/utils/dashboardMetrics";
import type { PipelineStage, Project } from "@/types";

const R = 80;
const ARC = Math.PI * R;

/** Half-circle gauge: share of CRM records that reached Confirm Order, plus converted vs still pre-sale. */
export function ConversionCard({ projects, stages }: { projects: Project[]; stages: PipelineStage[] }) {
  const { converted, presale, unconfirmed, total, rate } = computeConversion(projects, stages);
  const split = converted + presale;
  const convPct = split ? (converted / split) * 100 : 0;

  return (
    <div className="glass lift rounded-3xl p-4 sm:p-6 flex flex-col">
      <h2 className="flex items-center gap-2 text-lg text-text-primary"><Target size={18} className="text-success" /> Conversion</h2>

      <div className="relative mx-auto mt-4 w-full max-w-[240px]">
        <svg viewBox="0 0 200 110" className="w-full">
          <path d="M20 100 A80 80 0 0 1 180 100" fill="none" strokeWidth="14" strokeLinecap="round" className="stroke-text-primary/[0.07]" />
          {rate > 0 && (
          <path
            d="M20 100 A80 80 0 0 1 180 100" fill="none" strokeWidth="14" strokeLinecap="round"
            className="stroke-success draw-in"
            strokeDasharray={`${(rate / 100) * ARC} ${ARC}`}
            style={{ ["--len" as string]: `${(rate / 100) * ARC}` }}
          />
          )}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <Num className="text-3xl text-text-primary"><CountUp value={rate} format={(n) => `${n.toFixed(1)}%`} /></Num>
          <div className="text-xs text-text-muted">records converted</div>
        </div>
      </div>
      <p className="text-xs text-text-secondary text-center mt-2"><Num>{converted}</Num> of <Num>{total}</Num> CRM records reached Confirm Order</p>
      {unconfirmed > 0 && (
        <Link href="/crm" className="mx-auto mt-2 text-xs text-warning hover:underline text-center"><Num>{unconfirmed}</Num> of them not confirmed, so no stock is reserved</Link>
      )}

      <div className="mt-auto pt-5">
        <div className="flex h-8 rounded-xl overflow-hidden hatch">
          {converted > 0 && <div className="grow-x h-full bg-success/70" style={{ width: `${convPct}%` }} />}
        </div>
        <div className="flex justify-between mt-2">
          <div><Num className="text-xl text-text-primary">{converted}</Num><div className="text-xs text-text-muted">Reached Confirm Order</div></div>
          <div className="text-right"><Num className="text-xl text-text-primary">{presale}</Num><div className="text-xs text-text-muted">Still pre-sale</div></div>
        </div>
      </div>
    </div>
  );
}
