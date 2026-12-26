"use client";

import { displayDate } from "@/components/ui/calendar";
import { useDraggable } from "@dnd-kit/core";
import { Clock, FileText, Hourglass, Lock, LockOpen, MapPin, MessageCircle, Phone, Ruler, StickyNote } from "lucide-react";
import { useCustomerStore } from "@/lib/store/useCustomerStore";
import { usePipelineStages } from "@/lib/hooks/usePipelineStages";
import { isUnconfirmed } from "@/lib/utils/pipeline";
import { FOLLOW_UP_MIN_DAYS, FOLLOW_UP_RED_DAYS, projectIdleDays } from "@/lib/utils/dashboardMetrics";
import { Avatar } from "@/components/ui/Avatar";
import { useProjectUnread } from "@/lib/hooks/useProjectUnread";
import { Price } from "@/components/ui/Price";
import { useQuoteStore } from "@/lib/store/useQuoteStore";
import { calcQuoteTotal } from "@/lib/utils/quote";
import type { Project } from "@/types";

export function ProjectCard({ project, onClick }: { project: Project; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: project.id,
    disabled: project.stage === "Cancelled",
  });
  const quote = useQuoteStore((s) => s.quotes.find((q) => q.id === project.quoteId));
  const customer = useCustomerStore((s) => s.customers.find((c) => c.id === project.customerId));
  const unread = useProjectUnread()[project.id] ?? 0;
  const { stages } = usePipelineStages();
  const idle = projectIdleDays(project, stages);
  const stale = idle != null && idle >= FOLLOW_UP_MIN_DAYS;
  const red = stale && idle >= FOLLOW_UP_RED_DAYS;

  const style = transform
    ? {
        transform: `translate(${transform.x}px, ${transform.y}px) scale(${isDragging ? 1.02 : 1})`,
        opacity: isDragging ? 0.95 : 1,
        zIndex: isDragging ? 50 : undefined,
      }
    : undefined;

  const lastChangeDate = displayDate(project.lastStageChange);
  const daysInStage = project.lastStageChange
    ? Math.max(0, Math.floor((Date.now() - new Date(project.lastStageChange).getTime()) / 86_400_000))
    : null;
  const phone = customer?.phone?.trim();
  const architect = project.architect?.trim();
  const notes = project.notes?.trim();
  const quoteTone: Record<string, string> = {
    Draft: "bg-[#F3F4F6] text-text-secondary",
    Sent: "bg-brand-blue/10 text-brand-blue",
    Accepted: "bg-success/15 text-success",
    Rejected: "bg-danger/15 text-danger",
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        if (!isDragging) {
          e.stopPropagation();
          onClick();
        }
      }}
      className={`rise-in glass-tile rounded-2xl p-4 select-none transition-transform hover:-translate-y-0.5 ${project.stage === "Cancelled" ? "cursor-pointer opacity-70" : "cursor-grab active:cursor-grabbing"} ${isDragging ? "!shadow-drag" : ""}`}
    >
      {/* Header: record id, customer code, confirmed lock */}
      <div className="flex items-center gap-1.5 text-[10px] text-text-muted">
        <span className="font-numeric tabular-nums">#{String(project.id).padStart(4, "0")}</span>
        {customer?.customerCode && (
          <span className="rounded-full bg-[#F3F4F6] px-1.5 py-0.5 text-text-secondary">{customer.customerCode}</span>
        )}
        {customer?.segment && <span className="truncate">· {customer.segment}</span>}
        {project.confirmedAt && (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-success/15 px-1.5 py-0.5 text-success shrink-0" title={`Confirmed ${displayDate(project.confirmedAt)} — stock reserved`}>
            <Lock size={10} /> Confirmed
          </span>
        )}
        {isUnconfirmed(stages, project) && (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-warning/15 px-1.5 py-0.5 text-warning shrink-0" title="Past Confirm Order, but the deal isn't confirmed — no stock is reserved">
            <LockOpen size={10} /> Not confirmed
          </span>
        )}
      </div>

      {/* Customer name + idle badge (no stage change for 7+ days; red from 30) */}
      <div className="mt-1.5 flex items-start gap-2">
        <div className="flex-1 text-sm text-text-primary line-clamp-2">{project.customerName}</div>
        {stale && (
          <span
            title={`No stage change for ${idle} days — follow up`}
            className={`relative shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${red ? "bg-danger/15 text-danger" : "bg-warning/15 text-warning"}`}
          >
            {red && <span className="absolute inset-0 rounded-full bg-danger/20 animate-ping" aria-hidden />}
            <Hourglass size={11} /> <span className="font-numeric tabular-nums">{idle}d</span>
          </span>
        )}
      </div>

      {/* Contact details */}
      <div className="mt-2 space-y-1 text-xs text-text-secondary">
        {project.siteAddress && (
          <div className="flex items-center gap-1.5 min-w-0"><MapPin size={12} className="shrink-0 text-text-muted" /><span className="truncate">{project.siteAddress}</span></div>
        )}
        {phone && (
          <div className="flex items-center gap-1.5 min-w-0"><Phone size={12} className="shrink-0 text-text-muted" /><span className="truncate font-numeric tabular-nums">{phone}</span></div>
        )}
        {architect && (
          <div className="flex items-center gap-1.5 min-w-0"><Ruler size={12} className="shrink-0 text-text-muted" /><span className="truncate">{architect}</span></div>
        )}
      </div>

      {/* Linked quote: number, status, value */}
      <div className="mt-3">
        {quote ? (
          <div className="flex items-center gap-2 rounded-xl bg-brand-tint px-2.5 py-1.5 text-xs">
            <FileText size={12} className="shrink-0 text-brand-blue" />
            <span className="text-brand-blue truncate">{quote.number}</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] shrink-0 ${quoteTone[quote.status] ?? ""}`}>{quote.status}</span>
            <span className="ml-auto text-text-primary font-numeric tabular-nums shrink-0">
              <Price value={calcQuoteTotal(quote).grandTotal} currency={quote.currency} />
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 rounded-xl border border-dashed border-border px-2.5 py-1.5 text-[11px] text-text-muted">
            <FileText size={12} /> No quote linked
          </div>
        )}
      </div>

      {/* Latest note */}
      {notes && (
        <div className="mt-2 flex items-start gap-1.5 text-[11px] text-text-secondary" title={notes}>
          <StickyNote size={11} className="mt-0.5 shrink-0 text-text-muted" />
          <span className="line-clamp-2">{notes}</span>
        </div>
      )}

      {/* Row 4: assignee */}
      <div className="mt-3 pt-3 border-t border-border flex items-center">
        <Avatar name={project.assigned} size="xs" />
        <span className="ml-2 text-xs text-text-secondary truncate">{project.assigned}</span>
        {daysInStage != null && (
          <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-text-muted shrink-0" title={`In this stage since ${lastChangeDate}`}>
            <Clock size={10} /> <span className="font-numeric tabular-nums">{daysInStage === 0 ? "today" : `${daysInStage}d`}</span>
          </span>
        )}
        {unread > 0 && (
          <span
            className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand-blue text-white text-[11px] px-2 py-0.5 shadow-iconBtn shrink-0"
            title={`${unread} unread message${unread === 1 ? "" : "s"}`}
          >
            <MessageCircle size={11} /> <span className="font-numeric tabular-nums">{unread}</span>
          </span>
        )}
      </div>
    </div>
  );
}
