"use client";

import { useDraggable } from "@dnd-kit/core";
import { Hourglass, MessageCircle } from "lucide-react";
import { usePipelineStages } from "@/lib/hooks/usePipelineStages";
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

  const lastChangeDate = project.lastStageChange ? project.lastStageChange.slice(0, 10) : "";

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
      {/* Row 1: customer name + idle badge (no stage change for 7+ days; red from 30) */}
      <div className="flex items-start gap-2">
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

      {/* Row 2: site address */}
      <div className="mt-1 text-xs text-text-secondary truncate">{project.siteAddress}</div>

      {/* Row 3: linked quote + last stage-change date */}
      <div className="mt-3 flex items-center justify-between gap-2">
        {quote ? (
          <span className="text-xs text-brand-blue bg-brand-gradient-tint rounded-full px-2.5 py-1 truncate">
            {quote.number} · <Price value={calcQuoteTotal(quote).grandTotal} currency={quote.currency} />
          </span>
        ) : (
          <span />
        )}
        <span className="text-[10px] text-text-muted bg-[#F9FAFB] rounded-full px-2 py-0.5 shrink-0">
          {lastChangeDate}
        </span>
      </div>

      {/* Row 4: assignee */}
      <div className="mt-3 pt-3 border-t border-border flex items-center">
        <Avatar name={project.assigned} size="xs" />
        <span className="ml-2 text-xs text-text-secondary truncate">{project.assigned}</span>
        {unread > 0 && (
          <span
            className="ml-auto inline-flex items-center gap-1 rounded-full bg-brand-gradient text-white text-[11px] px-2 py-0.5 shadow-iconBtn shrink-0"
            title={`${unread} unread message${unread === 1 ? "" : "s"}`}
          >
            <MessageCircle size={11} /> <span className="font-numeric tabular-nums">{unread}</span>
          </span>
        )}
      </div>
    </div>
  );
}
