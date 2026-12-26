"use client";

import { displayDate } from "@/components/ui/calendar";
import { exportSheet } from "@/lib/utils/tableExport";
import { confirmDialog, type ConfirmOptions } from "@/components/ui/ConfirmDialog";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { POActions } from "./POActions";
import { FILTERS, LATE_DAYS, matches, waitingDays, type POFilter as Filter } from "@/lib/utils/poFilters";
import { Num } from "@/components/ui/Num";
import { Price } from "@/components/ui/Price";
import { useProductStore } from "@/lib/store/useProductStore";
import { usePurchaseOrders, PO_QUERY_KEY } from "@/lib/hooks/usePurchaseOrders";
import { STOCK_QUERY_KEY } from "@/lib/hooks/useStock";
import { printPO } from "@/lib/utils/poPdf";
import { ReceiveDeliveryModal } from "./ReceiveDeliveryModal";
import type { VendorPO, VendorPOStatus } from "@/types";
import { SkeletonList } from "@/components/ui/Skeleton";

export const poStatusColor: Record<VendorPOStatus, string> = {
  Draft: "#64748B",
  Issued: "#3B82F6",
  "Partially Received": "#F59E0B",
  Received: "#10B981",
  Cancelled: "#EF4444",
};

const th = "py-2.5 pr-4 text-xs uppercase tracking-wider text-text-muted font-normal text-left whitespace-nowrap";
const td = "py-3 pr-4 text-sm align-top";
// Actions stay pinned to the right edge, so on a narrow screen the buttons never scroll out of view.
const stickyCell = "sticky right-0";

function poTotal(po: VendorPO): number | null {
  if (po.items.every((i) => i.unitCost == null)) return null;
  return Math.round(po.items.reduce((s, i) => s + (i.unitCost ?? 0) * i.qtyOrdered, 0) * 100) / 100;
}

/** All vendor POs, newest first, with issue / receive / print / cancel / close-short / delete-draft actions. */
export function VendorPOList({ highlightId }: { highlightId?: number | null }) {
  const { data: pos, isLoading, isError } = usePurchaseOrders();
  const products = useProductStore((s) => s.products);
  const nameOf = new Map(products.map((p) => [p.id, p.name]));
  const queryClient = useQueryClient();
  const [receiving, setReceiving] = useState<VendorPO | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const refreshLists = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: PO_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: STOCK_QUERY_KEY }),
  ]);

  async function act(po: VendorPO, action: "issue" | "cancel" | "close", ask: ConfirmOptions, done: string) {
    if (!(await confirmDialog(ask))) return;
    setBusyId(po.id);
    const res = await fetch(`/api/procurement/pos/${po.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const body = await res.json();
    if (!res.ok) {
      setBusyId(null);
      toast.error(body.error ?? "Couldn't update the PO");
      return;
    }
    // Keep the row busy until the lists have reloaded, so its buttons never show the old status.
    await refreshLists();
    setBusyId(null);
    toast.success(done);
  }

  /** Delete a PO that never moved stock (Draft, or Cancelled with nothing received). */
  async function removePO(po: VendorPO) {
    if (!(await confirmDialog({ title: `Delete ${po.number}?`, message: "This can't be undone.", confirmLabel: "Delete", tone: "danger" }))) return;
    setBusyId(po.id);
    const res = await fetch(`/api/procurement/pos/${po.id}`, { method: "DELETE" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusyId(null);
      toast.error(body.error ?? "Couldn't delete the PO");
      return;
    }
    // Keep the row busy until the lists have reloaded, so its buttons never show the old status.
    await refreshLists();
    setBusyId(null);
    toast.success(`${po.number} deleted`);
  }

  function handleExport() {
    exportSheet(
      (pos ?? []).map((po) => ({
        PO: po.number, Vendor: po.vendorName, Brand: po.brand, Status: po.status, Currency: po.currency,
        Items: po.items.map((i) => `${nameOf.get(i.productId) ?? "#" + i.productId} ×${i.qtyOrdered}`).join(", "),
        "Units ordered": po.items.reduce((s, i) => s + i.qtyOrdered, 0), "Units received": po.items.reduce((s, i) => s + i.qtyReceived, 0),
        Created: po.createdAt.slice(0, 10), Notes: po.notes,
      })),
      "Vendor POs", "infinite_vendor_pos_export.xlsx", "purchase orders",
    );
  }

  const shown = (pos ?? []).filter((po) => matches(po, filter));
  // Only show Total when at least one PO carries unit costs; otherwise it's a column of dashes.
  const showTotal = (pos ?? []).some((po) => poTotal(po) != null);

  if (isLoading) return <SkeletonList rows={5} className="p-4 sm:p-6" />;
  if (isError || !pos) return <div className="text-center text-danger text-sm py-16">Couldn&apos;t load purchase orders</div>;

  // Dialogs sit outside the card: backdrop-blur makes the card the containing block for position:fixed.
  return (
    <>
    <div className="glass rounded-3xl p-4 sm:p-6">
      {pos.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-text-primary">No purchase orders yet</div>
          <div className="text-sm text-text-muted mt-1">Draft one from the Reorder queue.</div>
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-3">
            {FILTERS.map(([f, label]) => {
              const n = pos.filter((po) => matches(po, f)).length;
              if (n === 0 && f !== "all" && f !== "open") return null;
              return (
                <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
                  className={`chip px-3 py-1 text-xs ${filter === f ? "is-active" : ""}`}>
                  {label} <Num className={filter === f ? "text-white/80" : "text-text-muted"}>{n}</Num>
                </button>
              );
            })}
            <span className="flex-1" />
            <Button variant="secondary" size="sm" icon={Download} onClick={handleExport}>Export</Button>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full min-w-[880px]">
            <thead>
              <tr className="border-b border-border/60">
                <th className={th}>PO</th><th className={th}>Vendor</th><th className={th}>Items</th>
                <th className={th}>Received</th>{showTotal && <th className={th}>Total</th>}<th className={th}>Status</th><th className={th}>Created</th><th className={`${th} ${stickyCell} text-right pl-4`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr><td colSpan={8} className="text-center text-text-muted text-sm py-10">No {filter === "open" ? "open" : filter === "all" ? "" : filter.toLowerCase()} purchase orders</td></tr>
              )}
              {shown.map((po) => {
                const ordered = po.items.reduce((s, i) => s + i.qtyOrdered, 0);
                const received = po.items.reduce((s, i) => s + i.qtyReceived, 0);
                const pct = ordered > 0 ? Math.min(100, Math.round((received / ordered) * 100)) : 0;
                const waited = waitingDays(po);
                const late = waited != null && waited >= LATE_DAYS;
                return (
                  <tr key={po.id} className={`border-b border-border/40 last:border-0 ${po.id === highlightId ? "bg-brand-tint" : ""}`}>
                    <td className={`${td} font-numeric text-brand-blue whitespace-nowrap`}>{po.number}</td>
                    <td className={td}>
                      <div className="text-text-primary">{po.vendorName}</div>
                      {po.vendorName !== po.brand && <div className="text-xs text-text-muted">{po.brand}</div>}
                    </td>
                    <td className={`${td} max-w-[220px]`}>
                      <div className="text-text-primary"><Num>{po.items.length}</Num> {po.items.length === 1 ? "product" : "products"} · <Num>{ordered}</Num> {ordered === 1 ? "unit" : "units"}</div>
                      <div className="text-xs text-text-muted truncate">
                        {po.items.map((i) => `${nameOf.get(i.productId) ?? "#" + i.productId} ×${i.qtyOrdered}`).join(", ")}
                      </div>
                    </td>
                    <td className={`${td} min-w-[110px]`}>
                      <div><Num>{received}</Num><span className="text-text-muted"> / </span><Num>{ordered}</Num></div>
                      {po.status !== "Draft" && po.status !== "Cancelled" && (
                        <div className="mt-1.5 h-1.5 w-20 rounded-full bg-border overflow-hidden" aria-hidden>
                          <div className={`h-full rounded-full ${pct >= 100 ? "bg-success" : "bg-brand-blue"}`} style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </td>
                    {showTotal && <td className={td}><Price value={poTotal(po)} currency={po.currency} /></td>}
                    <td className={td}>
                      <Badge color={poStatusColor[po.status]}>{po.status}</Badge>
                      {waited != null && (
                        <div className={`mt-1 inline-flex items-center gap-1 text-xs ${late ? "text-warning" : "text-text-muted"}`}
                          title={late ? `Issued ${waited} days ago and not fully received — chase the vendor` : `Issued ${waited} days ago`}>
                          <Clock size={11} /> {waited === 0 ? "Issued today" : `Waiting ${waited}d`}
                        </div>
                      )}
                    </td>
                    <td className={`${td} text-text-muted whitespace-nowrap`}>{displayDate(po.createdAt)}</td>
                    <td className={`${td} ${stickyCell} text-right pl-4`}>
                      <POActions
                        po={po} received={received} busy={busyId === po.id}
                        onIssue={() => act(po, "issue", { title: `Issue ${po.number} to ${po.vendorName}?`, message: "It will count as coming from the vendor.", confirmLabel: "Issue" }, `${po.number} issued`)}
                        onReceive={() => setReceiving(po)}
                        onClose={() => act(po, "close", { title: `Close ${po.number} short?`, message: "Anything still outstanding stops counting as coming.", confirmLabel: "Close short" }, `${po.number} closed`)}
                        onCancel={() => act(po, "cancel", { title: `Cancel ${po.number}?`, confirmLabel: "Cancel PO", cancelLabel: "Keep it", tone: "danger" }, `${po.number} cancelled`)}
                        onDelete={() => removePO(po)}
                        onPrint={() => printPO(po, products)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </div>
      {receiving && <ReceiveDeliveryModal po={receiving} products={products} onClose={() => setReceiving(null)} />}
    </>
  );
}
