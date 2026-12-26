"use client";

import { useOpenParam } from "@/lib/hooks/useOpenParam";
import { useEffect, useState } from "react";
import { useProductStore } from "@/lib/store/useProductStore";
import { usePurchaseOrders } from "@/lib/hooks/usePurchaseOrders";
import { ReorderQueue } from "@/components/procurement/ReorderQueue";
import { VendorPOList } from "@/components/procurement/VendorPOList";
import { StockTable, type StockView } from "@/components/procurement/StockTable";
import { ProcurementSummary } from "@/components/procurement/ProcurementSummary";
import { ProcurementGuide } from "@/components/procurement/ProcurementGuide";
import { TablePageSkeleton } from "@/components/ui/TablePageSkeleton";
import { Num } from "@/components/ui/Num";

type Tab = "stock" | "reorder" | "pos";

export default function ProcurementPage() {
  const { fetchAll, loaded } = useProductStore();
  const { data: pos = [] } = usePurchaseOrders();
  const [tab, setTab] = useState<Tab>("stock");
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [stockView, setStockView] = useState<StockView>("all");
  const openCount = pos.filter((p) => p.status === "Draft" || p.status === "Issued" || p.status === "Partially Received").length;

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // ?view=out (the Dashboard's stock alert) opens the Stock tab already filtered.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") !== "out") return;
    setTab("stock");
    setStockView("out");
    window.history.replaceState(null, "", "/procurement");
  }, []);

  // ?open=<id> (search, links) shows that PO in the Vendor POs tab.
  useOpenParam(loaded, (id) => { setTab("pos"); setHighlightId(id); });

  if (!loaded) return <TablePageSkeleton statCards={4} />;

  return (
    <div>
      <h1 className="text-3xl font-medium text-text-primary">Procurement</h1>
      <p className="text-sm text-text-secondary mt-1">What to reorder, and what&apos;s on order from vendors</p>

      <ProcurementSummary
        pos={pos}
        activeView={tab === "stock" ? stockView : null}
        onStockView={(v) => { setTab("stock"); setStockView((cur) => (cur === v && tab === "stock" ? "all" : v)); }}
        onOpenPOs={() => setTab("pos")}
      />
      <ProcurementGuide />

      <div className="seg mt-6 mb-4">
        {([["stock", "Stock"], ["reorder", "Reorder queue"], ["pos", "Vendor POs"]] as const).map(([t, label]) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`seg-item px-4 py-1.5 text-sm ${tab === t ? "is-active" : ""}`}
          >
            {label}
            {t === "pos" && openCount > 0 && <Num className={`ml-1.5 text-xs text-text-muted`}>{openCount}</Num>}
          </button>
        ))}
      </div>

      {tab === "stock" ? (
        <StockTable view={stockView} onViewChange={setStockView} />
      ) : tab === "reorder" ? (
        <ReorderQueue onPOCreated={(po) => { setHighlightId(po.id); setTab("pos"); }} />
      ) : (
        <VendorPOList highlightId={highlightId} />
      )}
    </div>
  );
}
