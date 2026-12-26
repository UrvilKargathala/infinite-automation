"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, Printer, Send, PackageCheck, XCircle, CheckCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { VendorPO } from "@/types";

/** One PO row's actions: the next step as a button (Issue / Receive), everything else in a small menu. */
export function POActions({ po, received, busy, onIssue, onReceive, onClose, onCancel, onDelete, onPrint }: {
  po: VendorPO;
  received: number;
  busy: boolean;
  onIssue: () => void;
  onReceive: () => void;
  onClose: () => void;
  onCancel: () => void;
  onDelete: () => void;
  onPrint: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const open_ = po.status === "Issued" || po.status === "Partially Received";
  const items: { label: string; icon: typeof Printer; run: () => void; danger?: boolean }[] = [
    { label: "Print / PDF", icon: Printer, run: onPrint },
  ];
  if (po.status === "Partially Received") items.push({ label: "Close short", icon: CheckCheck, run: onClose });
  if (po.status === "Draft" || po.status === "Issued") items.push({ label: "Cancel PO", icon: XCircle, run: onCancel, danger: true });
  if ((po.status === "Draft" || po.status === "Cancelled") && received === 0) items.push({ label: "Delete", icon: Trash2, run: onDelete, danger: true });

  return (
    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
      {po.status === "Draft" && <Button size="sm" icon={Send} disabled={busy} onClick={onIssue}>Issue</Button>}
      {open_ && <Button size="sm" icon={PackageCheck} disabled={busy} onClick={onReceive}>Receive</Button>}
      <div ref={ref} className="relative">
        <button type="button" aria-label={`More actions for ${po.number}`} aria-expanded={open} disabled={busy}
          onClick={() => setOpen((o) => !o)}
          className="w-8 h-8 rounded-full inline-flex items-center justify-center text-text-secondary hover:text-brand-blue hover:bg-surface-alt transition-colors disabled:opacity-50">
          <MoreHorizontal size={16} />
        </button>
        {open && (
          <div className="absolute right-0 top-full mt-1 z-20 min-w-[160px] rounded-xl bg-white shadow-dropdown border border-border py-1 text-left">
            {items.map(({ label, icon: Icon, run, danger }) => (
              <button key={label} type="button" onClick={() => { setOpen(false); run(); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-surface-alt ${danger ? "text-danger" : "text-text-primary"}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
