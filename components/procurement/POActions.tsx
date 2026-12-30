"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, Printer, Send, PackageCheck, XCircle, CheckCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useAnchoredPopover } from "@/components/ui/useAnchoredPopover";
import type { VendorPO } from "@/types";

const MENU_WIDTH = 160;

/**
 * One PO row's actions: the next step as a button (Issue / Receive), everything else in a small menu.
 * The menu is drawn on <body>: inside the row, the next rows' pinned cells covered it.
 */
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const pos = useAnchoredPopover(open, close, triggerRef, menuRef, { minWidth: MENU_WIDTH, needHeight: 130 });
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  // The menu isn't next to its button in the page any more, so move the keyboard into it.
  const placed = pos !== null;
  useEffect(() => { if (placed) menuRef.current?.querySelector("button")?.focus({ preventScroll: true }); }, [placed]);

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
      <div>
        <button ref={triggerRef} type="button" aria-label={`More actions for ${po.number}`} aria-expanded={open} disabled={busy}
          onClick={() => setOpen((o) => !o)}
          className="w-8 h-8 rounded-full inline-flex items-center justify-center text-text-secondary hover:text-brand-blue hover:bg-surface-alt transition-colors disabled:opacity-50">
          <MoreHorizontal size={16} />
        </button>
        {open && pos && createPortal(
          <div ref={menuRef} style={{ left: pos.left, top: pos.top, minWidth: MENU_WIDTH, maxHeight: pos.maxHeight }}
            className={`fixed z-[100] overflow-y-auto rounded-xl bg-white shadow-dropdown border border-border py-1 text-left ${pos.up ? "-translate-y-full" : ""}`}>
            {items.map(({ label, icon: Icon, run, danger }) => (
              <button key={label} type="button" onClick={() => { setOpen(false); run(); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-surface-alt ${danger ? "text-danger" : "text-text-primary"}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>,
          document.body
        )}
      </div>
    </div>
  );
}
