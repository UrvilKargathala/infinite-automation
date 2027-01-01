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
import { useProductStore } from "@/lib/store/useProductStore";
import { useCustomerStore } from "@/lib/store/useCustomerStore";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { CURRENCIES, type CurrencyCode } from "@/lib/utils/currency";
import { Price } from "@/components/ui/Price";
import { Num } from "@/components/ui/Num";
import { NumberBox } from "@/components/ui/NumberBox";
import { calcLineTotal, calcSectionSubtotal, calcQuoteTotal, MAX_QTY } from "@/lib/utils/quote";
import { uid } from "@/lib/utils/uid";
import { printQuote } from "@/lib/utils/quotePdf";
import { kitBrandLabel, kitContents } from "@/lib/utils/kits";
import { useQuoteStockWarnings } from "@/lib/hooks/useQuoteStockWarnings";
import { plural } from "@/lib/utils/plural";
import { emptySection, useQuoteForm, type QuoteDraft } from "@/lib/hooks/useQuoteForm";
import { confirmDialog, confirmDiscard } from "@/components/ui/ConfirmDialog";
import { ProductPicker } from "./ProductPicker";
import { InstallChargeRow } from "./InstallChargeRow";
import { QuoteSaveStatus } from "./QuoteSaveStatus";
import { StockWarnings } from "./StockWarnings";
import type { Quote, Section, QuoteItem, QuoteStatus } from "@/types";
import { DatePicker } from "@/components/ui/DatePicker";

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
  const products = useProductStore((s) => s.products);
  const { customers, fetchAll: fetchCustomers } = useCustomerStore();

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const isEditing = !viewMode;
  const form = useQuoteForm({ open, quote, editing: isEditing });
  const { draft, opened, saved, setDraft, stockTaken } = form;

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const totals = useMemo(() => calcQuoteTotal({ ...draft, id: 0, number: "" } as Quote), [draft]);

  function patchDraft(p: Partial<QuoteDraft>) {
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

  function addItemsToSection(sectionId: string, items: QuoteItem[]) {
    setDraft((d) => ({
      ...d,
      sections: d.sections.map((s) =>
        s.id === sectionId ? { ...s, items: [...s.items, ...items] } : s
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
  const linesLocked = stockTaken && draft.status === "Accepted";

  // Not relevant once stock is taken, or on an already accepted quote (e.g. an imported past deal): saving takes nothing.
  const takesNoStock = stockTaken || (!!saved && opened.status === "Accepted" && draft.status === "Accepted");
  const stockWarnings = useQuoteStockWarnings(takesNoStock ? undefined : draft.sections);

  /** Accepting takes stock and un-accepting returns it, so say so first. */
  function confirmStockChange(): Promise<boolean> {
    if (draft.status === "Accepted" && !(saved && opened.status === "Accepted")) {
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
    if (saving) return;
    if (form.problem) { toast.error(form.problem); return; }
    if (form.statusChanged && !(await confirmStockChange())) return;
    setSaving(true);
    try {
      const change = await form.save(true);
      const done = quote ? "Quote updated" : "Quote created";
      if (change?.waiting) toast.warning(`${done}. ${plural(change.taken ?? 0, "unit")} taken from stock, ${change.waiting} waiting for stock`);
      else if (change?.taken) toast.success(`${done}. ${plural(change.taken, "unit")} taken from stock`);
      else if (change?.returned) toast.success(`${done}. ${plural(change.returned, "unit")} returned to stock`);
      else if (!quote || form.changedSinceOpen) toast.success(done);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't save the quote");
    } finally {
      setSaving(false);
    }
  }

  // X, Escape and a click outside: save what can be saved, and ask only about changes that would be lost.
  const closing = useRef(false);
  async function handleClose() {
    if (viewMode) return onClose();
    if (closing.current || saving) return;
    closing.current = true;
    try {
      if (form.canAutosave) await form.save().catch(() => {});
      if (form.hasUnsaved() && !(await confirmDiscard())) return;
      onClose();
    } finally {
      closing.current = false;
    }
  }

  async function handleUndo() {
    if (await confirmDialog({ title: "Undo your changes?", message: "The quote goes back to how it was when you opened it.", confirmLabel: "Undo changes", tone: "danger" })) form.undoAll();
  }

  function handlePrint() {
    const q = saved ? { ...saved, ...draft } : { ...draft, id: 0, number: "PREVIEW" } as Quote;
    printQuote(q, products, customers);
  }

  const title = viewMode ? `Quote ${quote?.number ?? ""}` : quote ? `Edit ${quote.number}` : saved ? `New quote ${saved.number}` : "New Quote";
  const saveLabel = saved ? "Save and close" : "Create quote";

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={
        <div>
          <div className="flex items-center gap-3">
            <span>{title}</span>
            {saved && <Badge color={statusColor(opened.status)}>{opened.status}</Badge>}
          </div>
          {isEditing && <QuoteSaveStatus form={form} saveLabel={saveLabel} />}
        </div>
      }
      maxWidth="max-w-6xl"
      savesItself
      footer={
        isEditing ? (
          <>
            {!saved && <Button variant="ghost" onClick={onClose} disabled={form.state.kind === "saving"}>Cancel</Button>}
            {quote && form.changedSinceOpen && !form.conflict && <Button variant="ghost" onClick={handleUndo} disabled={saving}>Undo changes</Button>}
            <Button variant="secondary" icon={Printer} onClick={handlePrint}>Print / PDF</Button>
            <Button onClick={handleSave} disabled={form.waitingFor === "a client" || saving || form.conflict}>
              {saving ? "Saving…" : saveLabel}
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
            deletedName={saved && !draft.customerId ? draft.client : undefined}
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
                onUpdateSection={(p) => updateSection(section.id, p)}
                onRemoveSection={() => removeSection(section.id)}
                onDuplicateSection={() => duplicateSection(section.id)}
                onAddItems={(items) => addItemsToSection(section.id, items)}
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
        <div className="w-96 max-w-full space-y-2">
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
          <InstallChargeRow value={totals.installCharge} currency={draft.currency} editable={isEditing && !linesLocked} onChange={(installCharge) => patchDraft({ installCharge })} />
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

interface SortableSectionProps {
  section: Section;
  sectionIndex: number;
  isEditing: boolean;
  currency: CurrencyCode;
  onUpdateSection: (p: Partial<Section>) => void;
  onRemoveSection: () => void;
  onDuplicateSection: () => void;
  onAddItems: (items: QuoteItem[]) => void;
  onUpdateItem: (itemId: string, p: Partial<QuoteItem>) => void;
  onRemoveItem: (itemId: string) => void;
}

function SortableSection({
  section,
  sectionIndex,
  isEditing,
  currency,
  onUpdateSection,
  onRemoveSection,
  onDuplicateSection,
  onAddItems,
  onUpdateItem,
  onRemoveItem,
}: SortableSectionProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  const products = useProductStore((s) => s.products);
  const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const [adding, setAdding] = useState(false);
  const hasLines = section.items.length > 0;

  const sn = sectionIndex + 1;
  const subtotal = calcSectionSubtotal(section);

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
            className="flex-1 min-w-0 text-lg text-text-primary bg-transparent border-none outline-none placeholder:text-text-muted"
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

      {/* Items table */}
      {hasLines && (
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
                      <NumberBox value={item.price} onChange={(price) => onUpdateItem(item.id, { price })} label={`Price of ${item.name}`} className="w-20 text-right" />
                    ) : (
                      <Price value={item.price} currency={currency} className="text-sm" />
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {isEditing ? (
                      <>
                        <NumberBox whole max={MAX_QTY} value={item.qty} onChange={(qty) => onUpdateItem(item.id, { qty })} label={`Quantity of ${item.name}`} invalid={item.qty < 1} className="w-14 text-center" />
                        {item.qty < 1 && <div className="mt-1 text-xs text-danger whitespace-nowrap">Enter 1+</div>}
                      </>
                    ) : (
                      <Num className="text-sm">{item.qty}</Num>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {isEditing ? (
                      <NumberBox max={100} value={item.discount} onChange={(discount) => onUpdateItem(item.id, { discount })} label={`Discount % on ${item.name}`} className="w-16 text-center" />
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
      )}
      {!isEditing && !hasLines && <div className="text-center text-text-muted text-sm py-8">No items in this section</div>}

      {/* An empty section shows the picker at once; after that "Add product" opens it under the lines. */}
      {isEditing && (hasLines && !adding ? (
        <Button variant="secondary" icon={Plus} onClick={() => setAdding(true)} className="mt-4 w-full sm:w-auto justify-center">Add product</Button>
      ) : (
        <div className={hasLines ? "mt-4" : ""}>
          <ProductPicker currency={currency} onAdd={(items) => { onAddItems(items); setAdding(false); }} onCancel={hasLines ? () => setAdding(false) : undefined} />
        </div>
      ))}
    </div>
  );
}
