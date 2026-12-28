"use client";

import { ScrollArea } from "@/components/ui/ScrollArea";
import { StockLoadError } from "@/components/procurement/StockLoadError";
import { exportSheet } from "@/lib/utils/tableExport";
import { useMemo, useState } from "react";
import { Download, FilePlus2, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Num } from "@/components/ui/Num";
import { useProductStore } from "@/lib/store/useProductStore";
import { useStock } from "@/lib/hooks/useStock";
import { usePurchaseOrders } from "@/lib/hooks/usePurchaseOrders";
import { PIPELINE_FACTOR, type StockStatus } from "@/lib/utils/inventory";
import { CreatePOModal, type DraftLine } from "./CreatePOModal";
import type { Product, VendorPO } from "@/types";
import { SkeletonTableRows } from "@/components/ui/Skeleton";
import { Select } from "@/components/ui/Select";

interface Row { product: Product; s: StockStatus; drafts: string[] }

const th = "px-3 py-3 text-xs uppercase tracking-wider text-text-muted font-normal text-left whitespace-nowrap";
const td = "px-3 py-3 text-sm";
const control = "glass-control border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none";

/** Every product where available < min buffer, in one table, with the suggested order and its breakdown. */
export function ReorderQueue({ onPOCreated }: { onPOCreated: (po: VendorPO) => void }) {
  const products = useProductStore((s) => s.products);
  const { byProduct, isLoading, isError, retry } = useStock();
  const { data: pos = [] } = usePurchaseOrders();
  const [search, setSearch] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [selBrand, setSelBrand] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<number, string>>({}); // productId → order qty being edited
  const [modalLines, setModalLines] = useState<DraftLine[] | null>(null);

  const allRows = useMemo(() => {
    // A product already on a Draft PO is flagged so nobody orders it twice.
    const drafts = new Map<number, string[]>();
    for (const po of pos.filter((p) => p.status === "Draft")) {
      for (const i of po.items) drafts.set(i.productId, [...(drafts.get(i.productId) ?? []), po.number]);
    }
    const rows: Row[] = [];
    for (const product of products) {
      const s = byProduct.get(product.id);
      if (s?.low) rows.push({ product, s, drafts: drafts.get(product.id) ?? [] });
    }
    return rows.sort((a, b) => a.product.brand.localeCompare(b.product.brand) || b.s.suggested - a.s.suggested);
  }, [products, byProduct, pos]);

  // Why the queue might be empty: products with no minimum level are never suggested.
  const noMinimum = products.filter((p) => (byProduct.get(p.id)?.minBuffer ?? 0) <= 0).length;
  const brands = [...new Set(allRows.map((r) => r.product.brand))];
  const q = search.trim().toLowerCase();
  const rows = allRows
    .filter((r) => !brandFilter || r.product.brand === brandFilter)
    .filter((r) => !q || `${r.product.name} ${r.product.sku} ${r.product.category}`.toLowerCase().includes(q));
  const picked = Object.keys(selected).length;

  function toggle(row: Row) {
    const brand = row.product.brand;
    const next = selBrand === brand ? { ...selected } : {};
    if (row.product.id in next) delete next[row.product.id];
    else next[row.product.id] = String(Math.max(1, row.s.suggested));
    setSelected(next);
    setSelBrand(Object.keys(next).length > 0 ? brand : null);
  }

  function handleExport() {
    exportSheet(
      rows.map(({ product, s }) => ({
        Product: product.name, SKU: product.sku, Brand: product.brand, Available: s.available, "In warehouse": s.physical,
        "Minimum level": s.minBuffer, "Short for orders": s.shortage, "To minimum": s.bufferGap, "For open quotes": Math.round(s.pipelineShare * 10) / 10,
        "Coming from vendor": s.incoming, "Suggested order": s.suggested,
      })),
      "Reorder queue", "infinite_reorder_queue_export.xlsx", "low-stock products",
    );
  }

  function openDraft() {
    setModalLines(allRows.filter((r) => r.product.id in selected).map((r) => ({ product: r.product, qty: Number(selected[r.product.id]) || 1 })));
  }

  if (isError) return <StockLoadError onRetry={retry} />;

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">
        These products are below their minimum level. The suggested order covers confirmed orders you can&apos;t fill yet,
        tops you back up to the minimum, and allows for <Num>{PIPELINE_FACTOR * 100}</Num>% of the units on open quotes, minus what&apos;s already coming from the vendor.
        Tick products of one brand, then <span className="text-text-primary">Draft PO</span>.
      </p>

      <div className="glass rounded-3xl overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-border flex items-center gap-3 flex-wrap">
          <div className="relative w-full sm:w-64">
            <Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 pointer-events-none text-text-secondary" />
            <input className={`${control} w-full pl-9`} placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select className={control} value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
            <option value="">All brands</option>
            {brands.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
          <span className="text-sm text-text-muted"><Num>{allRows.length}</Num> to reorder</span>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="secondary" icon={Download} onClick={handleExport}>Export</Button>
            <Button icon={FilePlus2} disabled={picked === 0} onClick={openDraft}>
              {picked > 0 ? <span>Draft PO · {selBrand} (<Num>{picked}</Num>)</span> : "Draft PO"}
            </Button>
          </div>
        </div>

        <ScrollArea>
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="bg-surface-alt">
                <th className={`${th} w-10`} />
                <th className={th}>Product</th>
                <th className={th}>Brand</th>
                <th className={th} title="Available (in warehouse minus units orders are waiting for) / in warehouse">Available / In warehouse</th>
                <th className={th} title="Minimum level: the lowest Available you want to hold">Minimum</th>
                <th className={th} title="Short for orders: units accepted orders need that you do not have">Short</th>
                <th className={th} title="Units needed to get Available back up to the minimum level">To minimum</th>
                <th className={th} title={`For quotes: ${PIPELINE_FACTOR * 100}% of units on Draft/Sent quotes`}>For quotes</th>
                <th className={th} title="Already coming on issued vendor orders">Coming</th>
                <th className={th} title="Short + To minimum + For quotes − Coming, rounded up">Suggested</th>
                <th className={th} title="How many you will order. Starts at the suggested number; you can change it.">Order</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <SkeletonTableRows cols={11} />
              ) : rows.length === 0 ? (
                <tr><td colSpan={11} className="text-center py-12">
                  <div className="text-text-primary">Nothing to reorder</div>
                  <div className="text-sm text-text-muted mt-1">
                    Every product with a minimum level has enough stock.
                    {noMinimum > 0 && <> <Num>{noMinimum}</Num> product{noMinimum === 1 ? " has" : "s have"} no minimum level, so {noMinimum === 1 ? "it is" : "they are"} never suggested — set one with Adjust stock in the Stock tab.</>}
                  </div>
                </td></tr>
              ) : rows.map((row) => {
                const { product, s } = row;
                const isSel = product.id in selected;
                const otherBrand = selBrand !== null && selBrand !== product.brand;
                return (
                  <tr key={product.id} className={`border-t border-border ${isSel ? "bg-brand-tint" : "hover:bg-surface-alt"}`}>
                    <td className={td}>
                      <input type="checkbox" checked={isSel} disabled={otherBrand} onChange={() => toggle(row)}
                        title={otherBrand ? "One PO per brand — clear the other selection first" : undefined}
                        aria-label={`Select ${product.name}`} className="accent-brand-blue" />
                    </td>
                    <td className={td}>
                      <div className="text-text-primary">{product.name}</div>
                      <div className="text-xs text-text-muted">{product.sku || "—"} · {product.category}</div>
                      {row.drafts.length > 0 && <div className="text-xs text-warning mt-0.5">On draft {row.drafts.join(", ")}</div>}
                    </td>
                    <td className={td}>{product.brand}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      <Num className={s.available < 0 ? "text-danger" : "text-text-primary"}>{s.available}</Num>
                      <span className="text-text-muted"> / </span><Num className="text-text-secondary">{s.physical}</Num>
                    </td>
                    <td className={td}><Num>{s.minBuffer}</Num></td>
                    <td className={td}><Num className={s.shortage > 0 ? "text-danger" : "text-text-muted"}>{s.shortage}</Num></td>
                    <td className={td}><Num>{s.bufferGap}</Num></td>
                    <td className={td}>
                      <Num>{+s.pipelineShare.toFixed(1)}</Num>
                      {s.quoted > 0 && <div className="text-xs text-text-muted">of <Num>{s.quoted}</Num> quoted</div>}
                    </td>
                    <td className={td}><Num className={s.incoming > 0 ? "text-brand-blue" : "text-text-muted"}>{s.incoming > 0 ? `−${s.incoming}` : 0}</Num></td>
                    <td className={td}>
                      <span
                        className="inline-flex cursor-help border-b border-dotted border-text-muted"
                        title={`${s.shortage} short for orders + ${s.bufferGap} to reach the minimum + ${+s.pipelineShare.toFixed(1)} for open quotes − ${s.incoming} already coming = ${s.suggested} (rounded up)`}
                      >
                        <Num className="text-text-primary">{s.suggested}</Num>
                      </span>
                    </td>
                    <td className={td}>
                      {isSel ? (
                        <input type="number" min={1} step={1} value={selected[product.id]}
                          onChange={(e) => setSelected({ ...selected, [product.id]: e.target.value })}
                          aria-label={`Order quantity for ${product.name}`}
                          className="w-20 glass-control border border-border rounded-lg py-1.5 px-2 text-sm font-numeric focus:border-brand-blue focus:outline-none" />
                      ) : <span className="text-text-muted">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollArea>
      </div>

      {modalLines && selBrand && (
        <CreatePOModal
          brand={selBrand}
          lines={modalLines}
          onClose={() => setModalLines(null)}
          onCreated={(po) => {
            setModalLines(null);
            setSelected({});
            setSelBrand(null);
            onPOCreated(po);
          }}
        />
      )}
    </div>
  );
}
