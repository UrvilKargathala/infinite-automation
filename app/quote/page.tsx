"use client";

import { displayDate } from "@/components/ui/calendar";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { useOpenParam } from "@/lib/hooks/useOpenParam";
import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { useState, useMemo, useEffect, useRef } from "react";
import { TablePageSkeleton } from "@/components/ui/TablePageSkeleton";
import { Search, FileText, Send, CheckCircle, XCircle, Plus, Eye, Pencil, Trash2, Printer, ClipboardList, Upload, Download } from "lucide-react";
import { toast } from "sonner";
import { useQuoteStore } from "@/lib/store/useQuoteStore";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useProductStore } from "@/lib/store/useProductStore";
import { useCustomerStore } from "@/lib/store/useCustomerStore";
import { can } from "@/lib/utils/permissions";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { QuoteModal } from "@/components/quote/QuoteModal";
import { Pagination } from "@/components/ui/Pagination";
import { Price } from "@/components/ui/Price";
import { calcQuoteTotal } from "@/lib/utils/quote";
import { printQuote } from "@/lib/utils/quotePdf";
import { exportQuotes, parseQuotes } from "@/lib/utils/quoteExcel";
import { showImportProblems } from "@/components/ui/ImportProblems";
import { errorMessage } from "@/lib/apiSend";
import { refreshDeals } from "@/lib/refreshDeals";
import { plural } from "@/lib/utils/plural";
import { useCurrency } from "@/lib/hooks/useCurrency";
import { useKits } from "@/lib/hooks/useKits";
import { useMaterialSlip } from "@/lib/hooks/useMaterialSlip";
import type { Quote, QuoteStatus } from "@/types";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/ui/StatCard";
import { CountUp } from "@/components/ui/CountUp";

const statusConfig: Record<QuoteStatus, { color: string; icon: typeof FileText }> = {
  Draft: { color: "#64748B", icon: FileText },
  Sent: { color: "#3B82F6", icon: Send },
  Accepted: { color: "#10B981", icon: CheckCircle },
  Rejected: { color: "#EF4444", icon: XCircle },
};

export default function QuotePage() {
  const { quotes, remove, importAll, loaded } = useQuoteStore();
  const currency = useCurrency();
  const fileRef = useRef<HTMLInputElement>(null);
  const role = useAuthStore((s) => s.user?.role ?? "Purchase");
  const canDeleteQuote = can(role, "deleteQuote");
  const products = useProductStore((s) => s.products);
  const customers = useCustomerStore((s) => s.customers);
  const { kits } = useKits();
  const materialSlip = useMaterialSlip();

  const loading = !loaded;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editQuote, setEditQuote] = useState<Quote | null>(null);
  const [viewMode, setViewMode] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new") === "1") {
      setEditQuote(null);
      setViewMode(false);
      setModalOpen(true);
      window.history.replaceState(null, "", "/quote");
    }
  }, []);

  const filtered = useMemo(() => {
    let list = quotes;
    if (statusFilter) list = list.filter((q) => q.status === statusFilter);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      list = list.filter(
        (q) =>
          q.number.toLowerCase().includes(s) ||
          q.client.toLowerCase().includes(s)
      );
    }
    // Newest first, so a quote you just created is at the top of page 1 instead of the end of the last page.
    return [...list].sort((a, b) => b.id - a.id);
  }, [quotes, statusFilter, search]);

  const PAGE_SIZE = 10;
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const safePage = Math.min(page, totalPages || 1);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => setPage(1), [search, statusFilter]);

  const stats = [
    { label: "Total quotes", value: quotes.length, icon: FileText },
    { label: "Draft", value: quotes.filter((q) => q.status === "Draft").length, icon: FileText },
    { label: "Accepted", value: quotes.filter((q) => q.status === "Accepted").length, icon: CheckCircle, valueClass: "text-success" },
    { label: "Rejected", value: quotes.filter((q) => q.status === "Rejected").length, icon: XCircle, valueClass: "text-danger" },
  ];

  // ?open=<id> (search, links) shows that quote.
  useOpenParam(!loading, async (id) => {
    const find = () => useQuoteStore.getState().quotes.find((x) => x.id === id);
    // A quote made since this list loaded isn't in it yet, which is usually the case for a notification.
    if (!find()) await refreshDeals();
    const q = find();
    if (q) openView(q);
    else toast.error("This quote couldn't be opened. It may have been deleted.");
  });

  function openEdit(q: Quote) {
    setEditQuote(q);
    setViewMode(false);
    setModalOpen(true);
  }

  function openView(q: Quote) {
    setEditQuote(q);
    setViewMode(true);
    setModalOpen(true);
  }

  function handlePrint(q: Quote) {
    printQuote(q, products, customers);
  }

  async function handleDelete(id: number) {
    if (await confirmDialog({ title: "Delete this quote?", message: "This can't be undone.", confirmLabel: "Delete", tone: "danger" })) {
      remove(id).then(() => toast.success("Quote deleted")).catch(() => {
        // error toast already shown by the store
      });
    }
  }

  function handleExport() {
    const n = exportQuotes(filtered, products);
    toast.success(n ? `${n} line items exported` : "No quotes to export");
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { quotes: parsed, problems } = parseQuotes(await file.arrayBuffer(), products, customers, currency, kits);
      if (problems.length > 0) return void showImportProblems(problems);
      if (parsed.length === 0) return toast.error("No quotes found (the sheet needs Client and SKU or Product Name columns)");
      await importAll(parsed);
      toast.success(`${plural(parsed.length, "quote")} imported`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  if (loading) return <TablePageSkeleton statCards={4} />;

  return (
    <div>
      <h1 className="text-3xl font-medium text-text-primary">Quotes</h1>
      <p className="text-sm text-text-secondary mt-1">Manage and track all quotations</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-6 sm:mt-8">
        {stats.map((s) => (
          <StatCard key={s.label} label={s.label} value={<CountUp value={s.value} />} icon={s.icon} valueClass={s.valueClass} />
        ))}
      </div>

      <div className="glass rounded-3xl overflow-hidden mt-6">
        <div className="p-3 sm:p-4 border-b border-border flex items-center gap-3 flex-wrap">
          <div className="relative w-full sm:w-auto">
            <Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 pointer-events-none text-text-secondary" />
            <input
              className="w-full sm:w-64 glass-control border border-border rounded-lg py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors"
              placeholder="Search quotes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            className="glass-control border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none transition-colors"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="Sent">Sent</option>
            <option value="Accepted">Accepted</option>
            <option value="Rejected">Rejected</option>
          </Select>
          <div className="ml-auto flex items-center gap-2">
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImport} />
            <Button variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()}>Import Excel</Button>
            <Button variant="secondary" icon={Download} onClick={handleExport}>Export</Button>
            <Button icon={Plus} onClick={() => { setEditQuote(null); setViewMode(false); setModalOpen(true); }}>
              New quote
            </Button>
          </div>
        </div>

        <ScrollArea>
        <table className="w-full min-w-[700px]">
          <thead>
            <tr className="bg-surface-alt">
              <th className="px-4 py-3 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Quote #</th>
              <th className="px-4 py-3 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Client</th>
              <th className="px-4 py-3 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Date</th>
              <th className="px-4 py-3 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Valid Until</th>
              <th className="px-4 py-3 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Amount</th>
              <th className="px-4 py-3 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Status</th>
              <th className="px-4 py-3 text-right text-xs uppercase tracking-wider text-text-muted font-normal">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center text-text-muted py-12">No quotes found</td>
              </tr>
            ) : (
              paged.map((q) => {
                const { grandTotal } = calcQuoteTotal(q);
                const sc = statusConfig[q.status];
                return (
                  <tr key={q.id} className="border-t border-border hover:bg-surface-alt transition-colors">
                    <td className="px-4 py-3 text-sm font-numeric tabular-nums text-brand-blue">{q.number}</td>
                    <td className="px-4 py-3 text-sm text-text-primary">{q.client}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{displayDate(q.date)}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{displayDate(q.validUntil)}</td>
                    <td className="px-4 py-3 text-sm text-text-primary"><Price value={grandTotal} currency={q.currency} /></td>
                    <td className="px-4 py-3"><Badge color={sc.color}>{q.status}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openView(q)} className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-alt hover:text-text-primary transition-colors" title="View">
                          <Eye size={16} />
                        </button>
                        <button onClick={() => openEdit(q)} className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-alt hover:text-text-primary transition-colors" title="Edit">
                          <Pencil size={16} />
                        </button>
                        <button onClick={() => handlePrint(q)} className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-alt hover:text-text-primary transition-colors" title="Print / PDF">
                          <Printer size={16} />
                        </button>
                        {q.status !== "Rejected" && (
                          <button onClick={() => materialSlip.print(q.id)} disabled={materialSlip.loading} className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-alt hover:text-text-primary transition-colors disabled:opacity-50" title="Material slip">
                            <ClipboardList size={16} />
                          </button>
                        )}
                        {canDeleteQuote && (
                          <button onClick={() => handleDelete(q.id)} className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-alt hover:text-danger transition-colors" title="Delete">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </ScrollArea>
        <Pagination
          page={safePage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      <QuoteModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditQuote(null); setViewMode(false); }}
        quote={editQuote}
        viewMode={viewMode}
      />
    </div>
  );
}
