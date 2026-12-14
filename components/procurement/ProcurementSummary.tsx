"use client";

import { PackageX, TrendingDown, Truck, ClipboardList } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { useProductStore } from "@/lib/store/useProductStore";
import { useStock } from "@/lib/hooks/useStock";
import { stockLevel } from "@/lib/utils/inventory";
import type { VendorPO } from "@/types";
import type { StockView } from "./StockTable";

/**
 * The four numbers a buyer looks at first. Each card is a shortcut: the first three filter the Stock tab,
 * the last opens Vendor POs. Counts come from the same stock helpers as the tables, so they always agree.
 */
export function ProcurementSummary({ pos, activeView, onStockView, onOpenPOs }: {
  pos: VendorPO[];
  activeView: StockView | null;
  onStockView: (v: StockView) => void;
  onOpenPOs: () => void;
}) {
  const products = useProductStore((s) => s.products);
  const { byProduct } = useStock();

  let out = 0, low = 0, incomingUnits = 0;
  for (const p of products) {
    const s = byProduct.get(p.id);
    const lvl = stockLevel(s);
    if (lvl === "out") out++;
    else if (lvl === "low") low++;
    incomingUnits += s?.incoming ?? 0;
  }
  const waiting = pos.filter((p) => p.status === "Issued" || p.status === "Partially Received").length;

  const hint = "text-xs text-text-muted mt-1 transition-colors group-hover:text-white/80";
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-6">
      <StatCard label="Out of stock" value={out} icon={PackageX} valueClass={out ? "text-danger" : undefined}
        onClick={() => onStockView("out")} active={activeView === "out"}
        footer={<div className={hint}>Nothing available to sell</div>} />
      <StatCard label="Running low" value={low} icon={TrendingDown} valueClass={low ? "text-warning" : undefined}
        onClick={() => onStockView("low")} active={activeView === "low"}
        footer={<div className={hint}>Under the minimum level — reorder these</div>} />
      <StatCard label="Coming from vendor" value={incomingUnits} icon={Truck}
        onClick={() => onStockView("incoming")} active={activeView === "incoming"}
        footer={<div className={hint}>Units on issued POs, not yet received</div>} />
      <StatCard label="POs waiting to arrive" value={waiting} icon={ClipboardList}
        onClick={onOpenPOs}
        footer={<div className={hint}>Issued or part received</div>} />
    </div>
  );
}
