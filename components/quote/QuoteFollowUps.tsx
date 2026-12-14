"use client";

import { AlarmClock, CalendarX2, FilePen } from "lucide-react";
import { Num } from "@/components/ui/Num";
import type { Quote } from "@/types";

const SOON_DAYS = 7;

function daysUntil(date: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(`${date}T00:00:00`);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

/** Open quotes (Draft / Sent) that need a nudge: expired, expiring within a week, and drafts never sent. */
export function QuoteFollowUps({ quotes, onOpen, onPick }: {
  quotes: Quote[];
  onOpen: (q: Quote) => void;
  onPick: (status: string) => void;
}) {
  const open = quotes.filter((q) => q.status === "Draft" || q.status === "Sent");
  const dated = open.filter((q) => q.validUntil).map((q) => ({ q, left: daysUntil(q.validUntil) }));
  const expired = dated.filter((x) => x.left < 0).sort((a, b) => a.left - b.left);
  const soon = dated.filter((x) => x.left >= 0 && x.left <= SOON_DAYS).sort((a, b) => a.left - b.left);
  const drafts = open.filter((q) => q.status === "Draft");

  const rows = [
    { key: "expired", icon: CalendarX2, tone: "text-danger bg-danger/10", label: "Expired, still open", hint: "Past valid-until — renew or close", items: expired.map((x) => ({ q: x.q, tag: `${-x.left}d ago` })) },
    { key: "soon", icon: AlarmClock, tone: "text-warning bg-warning/10", label: `Expiring in ${SOON_DAYS} days`, hint: "Follow up before they lapse", items: soon.map((x) => ({ q: x.q, tag: x.left === 0 ? "today" : `${x.left}d left` })) },
    { key: "drafts", icon: FilePen, tone: "text-brand-blue bg-brand-blue/10", label: "Drafts not sent", hint: "Finish and send to the client", items: drafts.map((q) => ({ q, tag: "Draft" })), pick: "Draft" },
  ];

  return (
    <div className="mt-5">
      <h3 className="text-sm text-text-secondary">Needs follow-up</h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-2">
        {rows.map((r, i) => (
          <div key={r.key} className="rise-in rounded-2xl bg-white/45 p-3" style={{ animationDelay: `${i * 70}ms` }}>
            <div className="flex items-center gap-2">
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${r.tone}`}><r.icon size={16} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-text-primary">{r.label}</p>
                <p className="text-[11px] text-text-muted truncate">{r.hint}</p>
              </div>
              <Num className="text-2xl text-text-primary">{r.items.length}</Num>
            </div>
            {r.items.length === 0 ? (
              <p className="text-xs text-text-muted mt-3">All clear</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {r.items.slice(0, 3).map(({ q, tag }) => (
                  <li key={q.id}>
                    <button onClick={() => onOpen(q)} className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs hover:bg-white/70 transition-colors">
                      <span className="text-brand-blue truncate">{q.number} · <span className="text-text-secondary">{q.client}</span></span>
                      <span className="text-text-muted shrink-0">{tag}</span>
                    </button>
                  </li>
                ))}
                {r.items.length > 3 && r.pick && (
                  <li><button onClick={() => onPick(r.pick!)} className="px-2 text-xs text-brand-blue hover:underline">Show all {r.items.length}</button></li>
                )}
                {r.items.length > 3 && !r.pick && <li className="px-2 text-xs text-text-muted">+{r.items.length - 3} more</li>}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
