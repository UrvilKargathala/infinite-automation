"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Gauge, ListChecks, FileText, Send, PackageCheck } from "lucide-react";

const KEY = "ia:procurement-guide-open";

const STEPS = [
  { icon: Gauge, title: "Set minimum levels", body: "In Stock, use Adjust stock to set the lowest amount you want on hand." },
  { icon: ListChecks, title: "Check the Reorder queue", body: "Products under their minimum show up here with a suggested amount." },
  { icon: FileText, title: "Draft a PO", body: "Tick products from one brand and create a vendor PO." },
  { icon: Send, title: "Issue it", body: "Mark it issued once you have ordered from the vendor. It then counts as coming." },
  { icon: PackageCheck, title: "Receive the delivery", body: "Stock goes up, and accepted quotes waiting for it take what they need first." },
] as const;

/** A short, collapsible "how this page works" strip. Remembers open/closed per browser. */
export function ProcurementGuide() {
  const [open, setOpen] = useState(true);
  useEffect(() => { if (localStorage.getItem(KEY) === "0") setOpen(false); }, []);
  const toggle = () => setOpen((o) => { localStorage.setItem(KEY, o ? "0" : "1"); return !o; });

  return (
    <div className="glass rounded-2xl mt-4">
      <button type="button" onClick={toggle} aria-expanded={open}
        className="w-full flex items-center justify-between px-4 py-3 text-sm text-text-primary">
        How procurement works
        <ChevronDown size={16} className={`text-text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 px-4 pb-4">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="flex gap-3 rounded-xl bg-surface-alt p-3">
              <span className="w-8 h-8 shrink-0 rounded-lg bg-brand-blue text-white flex items-center justify-center">
                <Icon size={15} />
              </span>
              <div className="min-w-0">
                <div className="text-sm text-text-primary"><span className="font-numeric text-text-muted mr-1">{i + 1}.</span>{title}</div>
                <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
