"use client";

import { ScrollArea } from "@/components/ui/ScrollArea";
import { StockLoadError } from "@/components/procurement/StockLoadError";
import { Button } from "@/components/ui/Button";
import { exportSheet } from "@/lib/utils/tableExport";
import { useMemo, useState } from "react";
import { Search, PackagePlus, Download } from "lucide-react";
import { Num } from "@/components/ui/Num";
import { Pagination } from "@/components/ui/Pagination";
import { useProductStore } from "@/lib/store/useProductStore";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useStock } from "@/lib/hooks/useStock";
import { can } from "@/lib/utils/permissions";
import { StockAdjustModal } from "./StockAdjustModal";
import { StockColumnHeading } from "./StockColumnHelp";
import { MinLevelCell } from "./MinLevelCell";
import type { Product } from "@/types";
import { stockLevel, STOCK_LEVEL_LABEL, type StockLevel } from "@/lib/utils/inventory";
import { SkeletonTableRows } from "@/components/ui/Skeleton";
import { Select } from "@/components/ui/Select";

const PAGE_SIZE = 15;
const th = "px-3 first:pl-4 last:pr-4 py-3 text-xs uppercase tracking-wider text-text-muted font-normal text-left whitespace-nowrap";
const td = "px-3 first:pl-4 last:pr-4 py-3 text-sm";
/** Stock filters — also set by the summary cards above the table. */
export type StockView = "all" | "attention" | "out" | "low" | "incoming" | "unset";
const VIEW_LABEL: Record<StockView, string> = {
  all: "All products", attention: "Needs attention", out: "Out of stock", low: "Running low",
  incoming: "Coming from vendor", unset: "No minimum set",
};
const LEVEL_RANK: Record<StockLevel, number> = { out: 0, low: 1, unset: 2, ok: 3 };
const LEVEL_BADGE: Record<StockLevel, string> = {
  out: "bg-danger/10 text-danger", low: "bg-warning/15 text-warning", unset: "bg-[#F3F4F6] text-text-secondary", ok: "bg-success/10 text-success",
};

const control = "glass-control border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none";

/** Every product's stock in plain words: in warehouse, waiting for stock, available, coming from vendor, minimum level — with Adjust stock. */
export function StockTable({ view, onViewChange }: { view: StockView; onViewChange: (v: StockView) => void }) {
  const products = useProductStore((s) => s.products);
  const role = useAuthStore((s) => s.user?.role ?? "Purchase");
  const canAdjust = can(role, "editStock");
  const { byProduct, isLoading, isError, retry } = useStock();
  const [search, setSearch] = useState("");
  const [brand, setBrand] = useState("");
  const [page, setPage] = useState(1);
  // Products with no stock, no orders, nothing coming and no minimum are noise in the full list.
  const [hideUnused, setHideUnused] = useState(true);
  const unused = (id: number) => {
    const st = byProduct.get(id);
    return !st || (st.physical === 0 && st.allocated === 0 && st.incoming === 0 && st.minBuffer === 0 && st.quoted === 0);
  };
  const [adjusting, setAdjusting] = useState<Product | null>(null);

  const brands = useMemo(() => [...new Set(products.map((p) => p.brand))].sort(), [products]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => !brand || p.brand === brand)
      .filter((p) => {
        const st = byProduct.get(p.id);
        const lvl = stockLevel(st);
        if (view === "attention") return lvl === "out" || lvl === "low";
        if (view === "incoming") return (st?.incoming ?? 0) > 0;
        return view === "all" || lvl === view;
      })
      .filter((p) => !(hideUnused && view === "all" && unused(p.id)))
      .filter((p) => !q || `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q))
      // Things that need attention first; within a level, products with any activity before all-zero ones.
      .sort((a, b) => {
        const sa = byProduct.get(a.id), sb = byProduct.get(b.id);
        const busy = (x: typeof sa) => Number(!!x && (x.physical !== 0 || x.allocated !== 0 || x.incoming !== 0));
        return LEVEL_RANK[stockLevel(sa)] - LEVEL_RANK[stockLevel(sb)] || busy(sb) - busy(sa) || a.name.localeCompare(b.name);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, byProduct, search, brand, view, hideUnused]);
  const unusedCount = view === "all" ? products.filter((p) => unused(p.id)).length : 0;

  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const safePage = Math.min(page, totalPages || 1);
  const paged = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function handleExport() {
    exportSheet(
      rows.map((p) => {
        const s = byProduct.get(p.id);
        return {
          Product: p.name, SKU: p.sku, Brand: p.brand, Category: p.category,
          "In warehouse": s?.physical ?? 0, "Waiting for stock": s?.allocated ?? 0, Available: s?.available ?? 0,
          "Coming from vendor": s?.incoming ?? 0, "Minimum level": s?.minBuffer ?? 0, Status: STOCK_LEVEL_LABEL[stockLevel(s)],
        };
      }),
      "Stock", "infinite_stock_export.xlsx", "products",
    );
  }

  if (isError) return <StockLoadError onRetry={retry} />;

  // Dialogs sit outside the card: backdrop-blur makes the card the containing block for position:fixed.
  return (
    <>
    <div className="glass rounded-3xl overflow-hidden">
      <div className="p-3 sm:p-4 border-b border-border flex items-center gap-3 flex-wrap">
        <div className="relative w-full sm:w-64">
          <Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 pointer-events-none text-text-secondary" />
          <input className={`${control} w-full pl-9`} placeholder="Search products..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <Select className={control} value={brand} onChange={(e) => { setBrand(e.target.value); setPage(1); }}>
          <option value="">All brands</option>
          {brands.map((b) => <option key={b} value={b}>{b}</option>)}
        </Select>
        <Select className={control} value={view} onChange={(e) => { onViewChange(e.target.value as StockView); setPage(1); }} aria-label="Filter by status">
          {(Object.keys(VIEW_LABEL) as StockView[]).map((v) => <option key={v} value={v}>{VIEW_LABEL[v]}</option>)}
        </Select>
        {view === "all" && unusedCount > 0 && (
          <label className="inline-flex items-center gap-2 text-sm text-text-secondary cursor-pointer select-none">
            <input type="checkbox" checked={hideUnused} onChange={(e) => { setHideUnused(e.target.checked); setPage(1); }} className="accent-brand-blue" />
            Hide unused products <span className="text-text-muted">(<Num>{unusedCount}</Num>)</span>
          </label>
        )}
        <Button variant="secondary" icon={Download} onClick={handleExport} className="sm:ml-auto">Export</Button>
      </div>

      <ScrollArea>
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="bg-surface-alt">
              <th className={th}>Product</th><th className={th}>SKU</th><th className={th}>Brand</th><th className={th}>Category</th>
              <th className={th}><StockColumnHeading column="physical">In warehouse</StockColumnHeading></th>
              <th className={th}><StockColumnHeading column="reserved">Waiting</StockColumnHeading></th>
              <th className={th}><StockColumnHeading column="free">Available</StockColumnHeading></th>
              <th className={th}><StockColumnHeading column="incoming">Coming</StockColumnHeading></th>
              <th className={th}><StockColumnHeading column="buffer">Minimum</StockColumnHeading></th>
              <th className={th}><StockColumnHeading column="status">Status</StockColumnHeading></th>
              {canAdjust && <th className={`${th} text-right`}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <SkeletonTableRows cols={11} />
            ) : paged.length === 0 ? (
              <tr><td colSpan={11} className="text-center text-text-muted py-12">{view === "all" ? "No products found" : `No products match “${VIEW_LABEL[view]}”`}
                {view === "all" && hideUnused && unusedCount > 0 && <div className="text-xs mt-1">Untick “Hide unused products” to see all {unusedCount}.</div>}</td></tr>
            ) : paged.map((p) => {
              const s = byProduct.get(p.id);
              return (
                <tr key={p.id} className="border-t border-border hover:bg-surface-alt">
                  <td className={`${td} text-text-primary`}>{p.name}</td>
                  <td className={`${td} font-numeric tabular-nums text-xs text-brand-blue`}>{p.sku || "—"}</td>
                  <td className={td}>{p.brand}</td>
                  <td className={td}>{p.category}</td>
                  <td className={td}><Num className="text-text-primary">{s?.physical ?? 0}</Num></td>
                  <td className={td}><Num className="text-text-secondary">{s?.allocated ?? 0}</Num></td>
                  <td className={td}><Num className={(s?.available ?? 0) < 0 ? "text-danger" : "text-text-primary"}>{s?.available ?? 0}</Num></td>
                  <td className={td}><Num className={s?.incoming ? "text-brand-blue" : "text-text-muted"}>{s?.incoming ?? 0}</Num></td>
                  <td className={td}><MinLevelCell productId={p.id} value={s?.minBuffer ?? 0} available={s?.available ?? 0} editable={canAdjust} /></td>
                  <td className={td}>
                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs whitespace-nowrap ${LEVEL_BADGE[stockLevel(s)]}`}>
                      {STOCK_LEVEL_LABEL[stockLevel(s)]}
                    </span>
                  </td>
                  {canAdjust && (
                    <td className={`${td} text-right`}>
                      <button onClick={() => setAdjusting(p)} aria-label="Adjust stock" title="Adjust stock"
                        className="w-8 h-8 rounded-full inline-flex items-center justify-center text-text-secondary hover:text-brand-blue hover:bg-surface-alt transition-colors">
                        <PackagePlus size={15} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollArea>
      <Pagination page={safePage} totalPages={totalPages} totalItems={rows.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
      <StockAdjustModal product={adjusting} stock={adjusting ? byProduct.get(adjusting.id) : undefined} onClose={() => setAdjusting(null)} />
    </>
  );
}
