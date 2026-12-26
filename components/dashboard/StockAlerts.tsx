"use client";

import { StockLoadError } from "@/components/procurement/StockLoadError";
import Link from "next/link";
import { PackageX } from "lucide-react";
import { Num } from "@/components/ui/Num";
import { useProductStore } from "@/lib/store/useProductStore";
import { useStock } from "@/lib/hooks/useStock";
import { usePurchaseOrders } from "@/lib/hooks/usePurchaseOrders";
import { stockLevel } from "@/lib/utils/inventory";
import { SkeletonList } from "@/components/ui/Skeleton";

const cardClass = "glass lift rounded-3xl p-4 sm:p-6";

/** Products under their minimum level (worst first), those out of stock with no minimum set, and what's on order. Links to Procurement. */
export function StockAlerts() {
  const products = useProductStore((s) => s.products);
  const { byProduct, isLoading, isError, retry } = useStock();
  const { data: pos = [] } = usePurchaseOrders();

  const low = products
    .map((p) => ({ p, s: byProduct.get(p.id) }))
    .filter((x) => x.s?.low)
    .sort((a, b) => (b.s!.suggested - a.s!.suggested) || (a.s!.available - b.s!.available));
  // Out of stock but with no minimum level, so the reorder rule never picks them up. Same count as Procurement's "Out of stock".
  const out = products.filter((p) => stockLevel(byProduct.get(p.id)) === "out");
  const silent = out.filter((p) => !byProduct.get(p.id)?.low).length;
  const open = pos.filter((po) => po.status === "Issued" || po.status === "Partially Received");
  const incomingUnits = open.reduce((n, po) => n + po.items.reduce((m, i) => m + Math.max(0, i.qtyOrdered - i.qtyReceived), 0), 0);
  const drafts = pos.filter((po) => po.status === "Draft").length;

  return (
    <div className={`${cardClass} flex flex-col`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg text-text-primary">Stock alerts</h2>
            {low.length > 0 && <span className="text-xs px-2 py-0.5 rounded-full bg-danger/10 text-danger"><Num>{low.length}</Num> to reorder</span>}
          </div>
          <p className="text-xs text-text-muted mt-0.5">
            <Num>{open.length}</Num> PO{open.length === 1 ? "" : "s"} on order · <Num>{incomingUnits}</Num> unit{incomingUnits === 1 ? "" : "s"} incoming
            {drafts > 0 && <> · <Num>{drafts}</Num> draft</>}
          </p>
        </div>
        <Link href="/procurement" className="text-xs text-brand-blue hover:underline shrink-0">View all →</Link>
      </div>

      {isLoading ? (
        <SkeletonList rows={4} className="mt-4" />
      ) : isError ? (
        <StockLoadError compact onRetry={retry} />
      ) : low.length === 0 && silent === 0 ? (
        <div className="flex-1 flex items-center justify-center text-center text-text-muted text-sm py-8">Every product is in stock and above its minimum level</div>
      ) : (
        <div className="mt-3 space-y-0.5 flex-1">
          {silent > 0 && (
            <Link href="/procurement?view=out" className="flex items-start gap-3 rounded-2xl bg-surface-warn border border-warning/25 p-3 mb-2 hover:border-warning/60 transition-colors">
              <PackageX size={16} className="shrink-0 mt-0.5 text-warning" />
              <span className="min-w-0">
                <span className="block text-sm text-text-primary"><Num>{silent}</Num> product{silent === 1 ? "" : "s"} out of stock, no minimum set</span>
                <span className="block text-xs text-text-secondary mt-0.5">They won&apos;t be suggested for reorder until you set a minimum level.</span>
              </span>
            </Link>
          )}
          {low.slice(0, 5).map(({ p, s }) => (
            <Link key={p.id} href="/procurement" className="flex items-center gap-3 p-2 -mx-2 rounded-xl hover:bg-surface-alt transition-colors">
              <PackageX size={16} className={`shrink-0 ${s!.available < 0 ? "text-danger" : "text-warning"}`} />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-text-primary truncate">{p.name}</div>
                <div className="text-xs text-text-muted truncate">
                  <Num className={s!.available < 0 ? "text-danger" : "text-text-secondary"}>{s!.available}</Num> available · minimum <Num>{s!.minBuffer}</Num>
                </div>
              </div>
              <span className="text-xs px-2 py-1 rounded-full bg-brand-tint text-brand-blue shrink-0 whitespace-nowrap">
                Order <Num>{s!.suggested}</Num>
              </span>
            </Link>
          ))}
          {low.length > 5 && (
            <Link href="/procurement" className="block text-xs text-brand-blue hover:underline text-center pt-2">+<Num>{low.length - 5}</Num> more in Procurement</Link>
          )}
        </div>
      )}
    </div>
  );
}
