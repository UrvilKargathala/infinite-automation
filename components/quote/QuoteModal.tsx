"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Plus, Trash2, GripVertical, Printer, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { useQuoteStore } from "@/lib/store/useQuoteStore";
import { useProductStore } from "@/lib/store/useProductStore";
import { useCustomerStore } from "@/lib/store/useCustomerStore";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { CURRENCIES, priceIn, type CurrencyCode } from "@/lib/utils/currency";
import { useCurrency } from "@/lib/hooks/useCurrency";
import { addDays, toISODate, today } from "@/components/ui/calendar";
import { Price } from "@/components/ui/Price";
import { Num } from "@/components/ui/Num";
import { calcLineTotal, calcSectionSubtotal, calcQuoteTotal, quoteProblem } from "@/lib/utils/quote";
import { changedFields, sameValue } from "@/lib/utils/changes";
import { refreshDeals } from "@/lib/refreshDeals";
import { printQuote } from "@/lib/utils/quotePdf";
import { kitBrandLabel, kitContents, kitQuoteLine } from "@/lib/utils/kits";
import { useKits } from "@/lib/hooks/useKits";
import { useStock } from "@/lib/hooks/useStock";
import { useQuoteStockWarnings } from "@/lib/hooks/useQuoteStockWarnings";
import { plural } from "@/lib/utils/plural";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { KitPickerList } from "./KitPickerList";
import { StockWarnings } from "./StockWarnings";
import type { Quote, Section, QuoteItem, QuoteStatus, Product } from "@/types";
import { DatePicker } from "@/components/ui/DatePicker";

/** Picker value for the "Kits" choice in the category dropdown. */
const KITS = "__kits__";

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function emptySection(): Section {
  return { id: uid(), name: "", items: [] };
}

const numberInputClass =
  "bg-white border border-border rounded py-1 px-2 text-sm focus:border-brand-blue focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

type QuoteDraft = Omit<Quote, "id" | "number">;

/** New quotes take the creator's Settings currency; local calendar dates so early-morning quotes aren't dated yesterday. */
function emptyQuoteDraft(currency: CurrencyCode): QuoteDraft {
  const now = today();
  return { clientId: null, customerId: null, client: "", date: toISODate(now), validUntil: toISODate(addDays(now, 30)), status: "Draft", currency, sections: [emptySection()] };
}

export function QuoteModal({
  open,
  onClose,
  quote,
  viewMode = false,
}: {
  open: boolean;
  onClose: () => void;
  quote: Quote | null;
  viewMode?: boolean;
}) {
  const { add, update } = useQuoteStore();
  const products = useProductStore((s) => s.products);
  const allCategories = useProductStore((s) => s.categories);
  const brandsByCategory = useProductStore((s) => s.brandsByCategory);
  const productsByBrandCategory = useProductStore((s) => s.productsByBrandCategory);
  const { customers, fetchAll: fetchCustomers } = useCustomerStore();

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const myCurrency = useCurrency();
  // The copy in the list is kept up to date, so prefer it over the one the form was opened with.
  const live = useQuoteStore((s) => (quote ? s.quotes.find((q) => q.id === quote.id) ?? quote : null));
  const initial = useMemo(() => {
    if (!live) return emptyQuoteDraft(myCurrency);
    const { id: _id, number: _n, ...rest } = live;
    return rest;
  }, [live, myCurrency]);
  const [draft, setDraft] = useState<QuoteDraft>(initial);
  // What the draft started from: only what differs from it is saved, and only if it's still what the server has.
  const [opened, setOpened] = useState<QuoteDraft>(initial);
  const dirty = !sameValue(draft, opened);
  const session = useRef<number | "new" | null>(null);

  // Fills the form when it opens, and again if a newer copy arrives before anything was changed. Typed work is never replaced.
  useEffect(() => {
    if (!open) { session.current = null; return; }
    const key = quote?.id ?? "new";
    if (session.current === key && dirty) return;
    session.current = key;
    setOpened(initial);
    setDraft(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, quote?.id, initial]);

  // The list may have been loaded hours ago: get the latest before the user starts editing.
  useEffect(() => {
    if (open && quote?.id && !viewMode) void refreshDeals();
  }, [open, quote?.id, viewMode]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const totals = useMemo(() => calcQuoteTotal({ ...draft, id: 0, number: "" } as Quote), [draft]);

  function patchDraft(p: Partial<typeof draft>) {
    setDraft((d) => ({ ...d, ...p }));
  }

  function updateSection(sectionId: string, patch: Partial<Section>) {
    setDraft((d) => ({
      ...d,
      sections: d.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)),
    }));
  }

  function removeSection(sectionId: string) {
    setDraft((d) => ({
      ...d,
      sections: d.sections.filter((s) => s.id !== sectionId),
    }));
  }

  function duplicateSection(sectionId: string) {
    setDraft((d) => {
      const idx = d.sections.findIndex((s) => s.id === sectionId);
      if (idx === -1) return d;
      const original = d.sections[idx];
      const copy: Section = {
        id: uid(),
        name: original.name,
        items: original.items.map((item) => ({ ...item, id: uid() })),
      };
      const sections = [...d.sections];
      sections.splice(idx + 1, 0, copy);
      return { ...d, sections };
    });
    toast.success("Section duplicated");
  }

  function addItemToSection(sectionId: string, item: QuoteItem) {
    setDraft((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId ? { ...s, items: [...s.items, item] } : s
      ),
    }));
  }

  function updateItem(sectionId: string, itemId: string, patch: Partial<QuoteItem>) {
    setDraft((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId
          ? { ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }
          : s
      ),
    }));
  }

  function removeItem(sectionId: string, itemId: string) {
    setDraft((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId ? { ...s, items: s.items.filter((i) => i.id !== itemId) } : s
      ),
    }));
  }

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setDraft((d) => {
      const oldIdx = d.sections.findIndex((s) => s.id === active.id);
      const newIdx = d.sections.findIndex((s) => s.id === over.id);
      if (oldIdx === -1 || newIdx === -1) return d;
      return { ...d, sections: arrayMove(d.sections, oldIdx, newIdx) };
    });
  }

  const [saving, setSaving] = useState(false);
  // Accepted on a CRM record: its products are already out of stock, so lines are locked until the status changes.
  const stockTaken = useProjectStore((s) => !!quote && s.projects.some((p) => p.quoteId === quote.id && p.confirmedAt && p.stage !== "Cancelled"));
  const linesLocked = stockTaken && draft.status === "Accepted";

  // Not relevant once stock is taken, or on an already accepted quote (e.g. an imported past deal): saving takes nothing.
  const takesNoStock = stockTaken || (!!quote && opened.status === "Accepted" && draft.status === "Accepted");
  const stockWarnings = useQuoteStockWarnings(takesNoStock ? undefined : draft.sections);

  /** Accepting takes stock and un-accepting returns it, so say so first. */
  function confirmStockChange(): Promise<boolean> {
    if (draft.status === "Accepted" && !(quote && opened.status === "Accepted")) {
      return confirmDialog({
        title: "Accept this quote?",
        message: "Its products are taken out of stock now." + (stockWarnings.short.length > 0 ? " Missing units are taken automatically when stock arrives." : ""),
        details: <StockWarnings warnings={stockWarnings} />,
        confirmLabel: "Accept quote",
      });
    }
    if (stockTaken && draft.status !== "Accepted") {
      return confirmDialog({ title: `Change this quote to ${draft.status}?`, message: "Its products go back into stock and its CRM record is no longer confirmed.", confirmLabel: "Change status", tone: "danger" });
    }
    return Promise.resolve(true);
  }

  // Close only once the save has landed, so the list behind already shows the new amount; on failure keep the draft.
  async function handleSave() {
    if (!draft.client.trim() || saving) return;
    const changes = quote ? changedFields(opened, draft) : draft;
    if (Object.keys(changes).length === 0) { toast.info("No changes to save"); return; }
    const problem = quoteProblem(changes);
    if (problem) { toast.error(problem); return; }
    if (!(await confirmStockChange())) return;
    setSaving(true);
    try {
      const change = quote ? await update(quote.id, changes, opened) : await add(draft);
      const saved = quote ? "Quote updated" : "Quote created";
      if (change?.waiting) toast.warning(`${saved}. ${plural(change.taken ?? 0, "unit")} taken from stock, ${change.waiting} waiting for stock`);
      else if (change?.taken) toast.success(`${saved}. ${plural(change.taken, "unit")} taken from stock`);
      else if (change?.returned) toast.success(`${saved}. ${plural(change.returned, "unit")} returned to stock`);
      else toast.success(saved);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't save the quote");
    } finally {
      setSaving(false);
    }
  }

  function handlePrint() {
    const q = quote ? { ...quote, ...draft } : { ...draft, id: 0, number: "PREVIEW" } as Quote;
    printQuote(q, products, customers);
  }

  const isEditing = !viewMode;
  const title = viewMode
    ? `Quote ${quote?.number ?? ""}`
    : quote
    ? `Edit ${quote.number}`
    : "New Quote";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <div className="flex items-center gap-3">
          <span>{title}</span>
          {quote && <Badge color={statusConfig(opened.status)}>{opened.status}</Badge>}
        </div>
      }
      maxWidth="max-w-6xl"
      dirty={isEditing && dirty}
      footer={
        isEditing ? (
          <>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button variant="secondary" icon={Printer} onClick={handlePrint}>Print / PDF</Button>
            <Button onClick={handleSave} disabled={!draft.client.trim() || !draft.customerId || saving}>
              {saving ? "Saving…" : quote ? "Save changes" : "Create quote"}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" icon={Printer} onClick={handlePrint}>Print / PDF</Button>
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </>
        )
      }
    >
      {/* Header fields */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {isEditing ? (
          <CustomerPicker
            label="Client"
            value={draft.customerId}
            onChange={(id, name) => patchDraft({ customerId: id, client: name })}
          />
        ) : (
          <div>
            <label className="block text-sm text-text-primary mb-1">Client</label>
            <div className="text-sm text-text-primary py-2.5">{draft.client}</div>
          </div>
        )}
        <DatePicker label="Date" value={draft.date} onChange={(e) => patchDraft({ date: e.target.value })} disabled={!isEditing} />
        <DatePicker label="Valid Until" value={draft.validUntil} onChange={(e) => patchDraft({ validUntil: e.target.value })} disabled={!isEditing} />
        <div>
          <label className="block text-sm text-text-primary mb-1">Status</label>
          {isEditing ? (
            <Select
              className="w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none transition-colors"
              value={draft.status}
              onChange={(e) => patchDraft({ status: e.target.value as QuoteStatus })}
            >
              <option value="Draft">Draft</option>
              <option value="Sent">Sent</option>
              <option value="Accepted">Accepted</option>
              <option value="Rejected">Rejected</option>
            </Select>
          ) : (
            <div className="py-2.5"><Badge color={statusColor(draft.status)}>{draft.status}</Badge></div>
          )}
        </div>
      </div>

      {isEditing && linesLocked && (
        <div className="mb-4 rounded-xl bg-brand-tint px-3 py-3 text-sm text-text-secondary">
          This quote is accepted and its products are out of stock already. Change the status to edit them.
        </div>
      )}
      {isEditing && <StockWarnings warnings={stockWarnings} className="mb-4" />}

      {/* Sections */}
      <div className="space-y-4">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={draft.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            {draft.sections.map((section, si) => (
              <SortableSection
                key={section.id}
                section={section}
                sectionIndex={si}
                isEditing={isEditing && !linesLocked}
                currency={draft.currency}
                allCategories={allCategories()}
                brandsByCategory={brandsByCategory}
                productsByBrandCategory={productsByBrandCategory}
                onUpdateSection={(p) => updateSection(section.id, p)}
                onRemoveSection={() => removeSection(section.id)}
                onDuplicateSection={() => duplicateSection(section.id)}
                onAddItem={(item) => addItemToSection(section.id, item)}
                onUpdateItem={(itemId, p) => updateItem(section.id, itemId, p)}
                onRemoveItem={(itemId) => removeItem(section.id, itemId)}
              />
            ))}
          </SortableContext>
        </DndContext>

        {isEditing && !linesLocked && (
          <button
            onClick={() => patchDraft({ sections: [...draft.sections, emptySection()] })}
            className="w-full py-3 border-2 border-dashed border-border rounded-2xl text-sm text-text-secondary hover:border-brand-blue hover:text-brand-blue transition-colors flex items-center justify-center gap-2"
          >
            <Plus size={16} /> Add section
          </button>
        )}
      </div>

      {/* Totals */}
      <div className="mt-6 flex justify-end">
        <div className="w-72 space-y-2">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Currency</span>
            {/* The currency is set in Settings for new quotes; a saved quote keeps the one it was created in. */}
            <span>
              {CURRENCIES[draft.currency].name} ({CURRENCIES[draft.currency].symbol})
              {!quote && " · from Settings"}
            </span>
          </div>
          <div className="flex justify-between text-sm text-text-secondary">
            <span>Subtotal</span><Price value={totals.subtotal} currency={draft.currency} className="text-text-primary" />
          </div>
          {totals.taxRate > 0 && (
            <div className="flex justify-between text-sm text-text-secondary">
              <span>{totals.taxLabel} ({Math.round(totals.taxRate * 100)}%)</span><Price value={totals.tax} currency={draft.currency} className="text-text-primary" />
            </div>
          )}
          <div className="border-t border-border pt-2 flex justify-between text-lg text-text-primary">
            <span>Grand Total</span><Price value={totals.grandTotal} currency={draft.currency} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

const STATUS_COLORS: Record<QuoteStatus, string> = {
  Draft: "#64748B",
  Sent: "#3B82F6",
  Accepted: "#10B981",
  Rejected: "#EF4444",
};

function statusColor(s: QuoteStatus) { return STATUS_COLORS[s]; }
function statusConfig(s: QuoteStatus) { return STATUS_COLORS[s]; }

interface SortableSectionProps {
  section: Section;
  sectionIndex: number;
  isEditing: boolean;
  currency: CurrencyCode;
  allCategories: string[];
  brandsByCategory: (c: string) => string[];
  productsByBrandCategory: (b: string, c: string) => Product[];
  onUpdateSection: (p: Partial<Section>) => void;
  onRemoveSection: () => void;
  onDuplicateSection: () => void;
  onAddItem: (item: QuoteItem) => void;
  onUpdateItem: (itemId: string, p: Partial<QuoteItem>) => void;
  onRemoveItem: (itemId: string) => void;
}

function SortableSection({
  section,
  sectionIndex,
  isEditing,
  currency,
  allCategories,
  brandsByCategory,
  productsByBrandCategory,
  onUpdateSection,
  onRemoveSection,
  onDuplicateSection,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
}: SortableSectionProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  const [pickerCat, setPickerCat] = useState("");
  const [pickerBrand, setPickerBrand] = useState("");
  const [selectedQty, setSelectedQty] = useState(() => new Map<number, number>());
  const [showProductPopup, setShowProductPopup] = useState(false);
  const [selectedKits, setSelectedKits] = useState(() => new Map<number, number>());
  const { kits } = useKits();
  const products = useProductStore((s) => s.products);
  const { byProduct: stock } = useStock();
  const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const isKits = pickerCat === KITS;

  const sn = sectionIndex + 1;
  const subtotal = calcSectionSubtotal(section);
  const availableBrands = pickerCat ? brandsByCategory(pickerCat) : [];
  const prods = pickerCat && pickerBrand ? productsByBrandCategory(pickerBrand, pickerCat).filter((p) => p.status === "Active") : [];

  function toggleProduct(id: number) {
    setSelectedQty((prev) => {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id); else next.set(id, 1);
      return next;
    });
  }

  function setQty(id: number, qty: number) {
    setSelectedQty((prev) => new Map(prev).set(id, Math.max(1, qty)));
  }

  function handleAdd() {
    if (isKits) {
      const byId = new Map(products.map((p) => [p.id, p]));
      kits.filter((k) => selectedKits.has(k.id)).forEach((k) => onAddItem(kitQuoteLine(k, selectedKits.get(k.id) ?? 1, byId, currency, uid())));
      setPickerCat("");
      setSelectedKits(new Map());
      return;
    }
    const selected = prods.filter((p) => selectedQty.has(p.id));
    selected.forEach((prod) => {
      onAddItem({
        id: uid(),
        productId: prod.id,
        name: prod.name,
        category: prod.category,
        brand: prod.brand,
        description: prod.description,
        qty: selectedQty.get(prod.id) ?? 1,
        price: priceIn(prod, currency) ?? 0,
        discount: 0,
      });
    });
    setPickerCat("");
    setPickerBrand("");
    setSelectedQty(new Map());
    setShowProductPopup(false);
  }

  return (
    <div ref={setNodeRef} style={style} className="bg-white rounded-2xl shadow-card p-5">
      {/* Section header */}
      <div className="flex items-center gap-3 mb-4">
        {isEditing && (
          <button {...attributes} {...listeners} className="cursor-grab text-text-muted hover:text-text-secondary">
            <GripVertical size={18} />
          </button>
        )}
        <div className="w-8 h-8 rounded-full bg-brand-blue grid place-items-center text-white text-sm shrink-0">
          <Num>{sn}</Num>
        </div>
        {isEditing ? (
          <input
            className="flex-1 text-lg text-text-primary bg-transparent border-none outline-none placeholder:text-text-muted"
            placeholder="Section name..."
            value={section.name}
            onChange={(e) => onUpdateSection({ name: e.target.value })}
          />
        ) : (
          <span className="flex-1 text-lg text-text-primary">{section.name || "Untitled Section"}</span>
        )}
        <Price value={subtotal} currency={currency} className="text-sm text-text-secondary" />
        {isEditing && (
          <button
            onClick={onDuplicateSection}
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary transition-colors"
            aria-label="Duplicate section"
            title="Duplicate section"
          >
            <Copy size={16} />
          </button>
        )}
        {isEditing && (
          <button
            onClick={onRemoveSection}
            className="p-1.5 rounded-lg text-text-muted hover:text-danger transition-colors"
            aria-label="Delete section"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      {/* Cascading picker */}
      {isEditing && (
        <>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-end mb-4">
            <div className="flex-1">
              <Select
                className="w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none transition-colors"
                value={pickerCat}
                onChange={(e) => { setPickerCat(e.target.value); setPickerBrand(""); setSelectedQty(new Map()); setSelectedKits(new Map()); setShowProductPopup(false); }}
              >
                <option value="">Choose category</option>
                <option value={KITS}>Kits (product groups)</option>
                {allCategories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            {!isKits && <div className="flex-1">
              <Select
                className="w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none transition-colors disabled:opacity-50"
                value={pickerBrand}
                onChange={(e) => { setPickerBrand(e.target.value); setSelectedQty(new Map()); setShowProductPopup(e.target.value !== ""); }}
                disabled={!pickerCat}
              >
                <option value="">Choose brand</option>
                {availableBrands.map((b) => <option key={b} value={b}>{b}</option>)}
              </Select>
            </div>}
            <Button icon={Plus} disabled={(isKits ? selectedKits.size : selectedQty.size) === 0} onClick={handleAdd} className="shrink-0 w-full sm:w-auto justify-center">
              Add ({isKits ? selectedKits.size : selectedQty.size})
            </Button>
          </div>
          {isKits && <KitPickerList currency={currency} selected={selectedKits} onChange={setSelectedKits} />}
          {showProductPopup && prods.length > 0 && (
            <div className="mb-4 border border-border rounded-xl p-3 bg-surface-alt max-h-56 overflow-y-auto">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-text-muted uppercase tracking-wider">Select products</span>
                <button
                  className="text-xs text-brand-blue hover:underline"
                  onClick={() => {
                    if (selectedQty.size === prods.length) {
                      setSelectedQty(new Map());
                    } else {
                      setSelectedQty(new Map(prods.map((p) => [p.id, selectedQty.get(p.id) ?? 1])));
                    }
                  }}
                >
                  {selectedQty.size === prods.length ? "Deselect all" : "Select all"}
                </button>
              </div>
              <div className="space-y-1">
                {prods.map((p) => (
                  <label key={p.id} className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-white cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={selectedQty.has(p.id)}
                      onChange={() => toggleProduct(p.id)}
                      className="w-4 h-4 rounded border-border text-brand-blue focus:ring-brand-blue accent-[#1C5FCC]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-text-primary truncate">{p.name}</div>
                      {p.sku && <div className="text-xs text-text-muted font-numeric">{p.sku}</div>}
                    </div>
                    {stock.has(p.id) && (
                      <span className={`text-xs shrink-0 ${stock.get(p.id)!.available > 0 ? "text-text-muted" : "text-danger"}`}><Num>{Math.max(0, stock.get(p.id)!.available)}</Num> available</span>
                    )}
                    {selectedQty.has(p.id) && pickerCat.includes("Controller") && (
                      <input
                        type="number"
                        min={1}
                        value={selectedQty.get(p.id)}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setQty(p.id, Number(e.target.value) || 1)}
                        className={`${numberInputClass} w-14 text-center shrink-0`}
                      />
                    )}
                    {priceIn(p, currency) == null
                      ? <span className="text-sm text-warning shrink-0">Not set</span>
                      : <Price value={priceIn(p, currency)} currency={currency} className="text-sm text-text-primary shrink-0" />}
                  </label>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Items table */}
      {section.items.length > 0 ? (
        <div className="overflow-x-auto">
        <table className="w-full min-w-[600px]">
          <thead>
            <tr className="bg-surface-alt">
              <th className="px-3 py-2 text-left text-xs uppercase tracking-wider text-text-muted font-normal w-16">Sr.</th>
              <th className="px-3 py-2 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Product</th>
              <th className="px-3 py-2 text-left text-xs uppercase tracking-wider text-text-muted font-normal">Description</th>
              <th className="px-3 py-2 text-left text-xs uppercase tracking-wider text-text-muted font-normal w-28">Brand</th>
              <th className="px-3 py-2 text-right text-xs uppercase tracking-wider text-text-muted font-normal w-24">Price</th>
              <th className="px-3 py-2 text-center text-xs uppercase tracking-wider text-text-muted font-normal w-16">Qty</th>
              <th className="px-3 py-2 text-center text-xs uppercase tracking-wider text-text-muted font-normal w-20">Disc %</th>
              <th className="px-3 py-2 text-right text-xs uppercase tracking-wider text-text-muted font-normal w-28">Total</th>
              {isEditing && <th className="w-10"></th>}
            </tr>
          </thead>
          <tbody>
            {section.items.map((item, ii) => {
              const lt = calcLineTotal(item.qty, item.price, item.discount);
              return (
                <tr key={item.id} className="border-t border-border">
                  <td className="px-3 py-2 text-sm text-text-muted"><Num>{sn}.{ii + 1}</Num></td>
                  <td className="px-3 py-2 text-sm text-text-primary">
                    {item.components ? (
                      <span className="inline-flex items-center gap-1.5">{item.name}<Badge color="#1C5FCC">Kit</Badge></span>
                    ) : item.category.includes("Controller") ? item.category : item.name}
                  </td>
                  <td className="px-3 py-2 text-xs text-text-muted max-w-[220px]">
                    {item.components ? (
                      <>
                        {item.description && <div>{item.description}</div>}
                        <div className="text-text-secondary" title={kitContents(item.components)}>Includes {kitContents(item.components)}</div>
                      </>
                    ) : item.description || "—"}
                  </td>
                  <td className={`px-3 py-2 text-xs text-text-secondary ${item.components ? "max-w-[140px]" : "whitespace-nowrap"}`}>{item.components ? kitBrandLabel(item.components, productsById) : item.brand}</td>
                  <td className="px-3 py-2 text-right">
                    {isEditing ? (
                      <input
                        type="number"
                        className={`${numberInputClass} w-20 text-right`}
                        value={item.price}
                        min={0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => onUpdateItem(item.id, { price: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    ) : (
                      <Price value={item.price} currency={currency} className="text-sm" />
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {isEditing && !item.category.includes("Controller") ? (
                      <input
                        type="number"
                        className={`${numberInputClass} w-14 text-center`}
                        value={item.qty}
                        min={1}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => onUpdateItem(item.id, { qty: Math.max(1, Number(e.target.value) || 1) })}
                      />
                    ) : (
                      <Num className="text-sm">{item.qty}</Num>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {isEditing ? (
                      <input
                        type="number"
                        className={`${numberInputClass} w-16 text-center`}
                        value={item.discount}
                        min={0}
                        max={100}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => onUpdateItem(item.id, { discount: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                      />
                    ) : (
                      <Num className="text-sm">{item.discount}%</Num>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right text-sm text-text-primary"><Price value={lt} currency={currency} /></td>
                  {isEditing && (
                    <td className="px-1 py-2">
                      <button onClick={() => onRemoveItem(item.id)} className="p-1 rounded text-text-muted hover:text-danger transition-colors">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      ) : (
        <div className="text-center text-text-muted text-sm py-8">
          {isEditing ? "Add products using the picker above" : "No items in this section"}
        </div>
      )}
    </div>
  );
}
