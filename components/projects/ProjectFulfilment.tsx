"use client";

import { displayDate } from "@/components/ui/calendar";
import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PackageCheck, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StockWarnings } from "@/components/quote/StockWarnings";
import { useQuoteStockWarnings } from "@/lib/hooks/useQuoteStockWarnings";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useQuoteStore } from "@/lib/store/useQuoteStore";
import { plural } from "@/lib/utils/plural";
import type { Project } from "@/types";

/** Confirm-the-deal card in the project panel: takes the linked quote's products out of stock, then links to the order slip. */
export function ProjectFulfilment({ project }: { project: Project }) {
  const confirm = useProjectStore((s) => s.confirm);
  const [busy, setBusy] = useState(false);
  const quote = useQuoteStore((s) => s.quotes.find((q) => q.id === project.quoteId));
  const stockWarnings = useQuoteStockWarnings(project.confirmedAt ? undefined : quote?.sections);

  async function handleConfirm() {
    const ok = await confirmDialog({
      title: "Confirm this deal?",
      message: "The linked quote is marked Accepted, its products are taken out of stock now, and a record still before Confirm Order moves there."
        + (stockWarnings.short.length > 0 ? " Missing units are taken automatically when stock arrives." : ""),
      details: <StockWarnings warnings={stockWarnings} />,
      confirmLabel: "Confirm",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const { taken, waiting } = await confirm(project.id);
      if (waiting > 0) toast.warning(`Deal confirmed. ${plural(taken, "unit")} taken from stock, ${waiting} waiting for stock`);
      else toast.success(`Deal confirmed. ${plural(taken, "unit")} taken from stock`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't confirm the project");
    } finally {
      setBusy(false);
    }
  }

  if (project.confirmedAt) {
    return (
      <div className="rounded-xl bg-success/5 border border-success/20 px-3 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <PackageCheck size={18} className="text-success shrink-0" />
          <div className="min-w-0">
            <div className="text-sm text-text-primary">Confirmed · stock taken</div>
            <div className="text-xs text-text-muted">{displayDate(project.confirmedAt)}</div>
          </div>
        </div>
        <Link href={`/crm/${project.id}/order-slip`}>
          <Button variant="secondary" icon={ClipboardList}>Order slip</Button>
        </Link>
      </div>
    );
  }

  if (project.stage === "Cancelled") return null;

  if (!project.quoteId) {
    return (
      <div className="rounded-xl bg-surface-alt px-3 py-3 text-xs text-text-muted">
        Link a quote to confirm this deal and take its products from stock.
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-brand-tint px-3 py-3 flex items-center justify-between gap-3">
      <div className="text-xs text-text-secondary">Deal agreed? Confirm it to take the quote&apos;s products out of stock.</div>
      <Button icon={PackageCheck} onClick={handleConfirm} disabled={busy}>
        {busy ? "Confirming…" : "Confirm"}
      </Button>
    </div>
  );
}
