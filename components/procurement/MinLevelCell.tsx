"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { Num } from "@/components/ui/Num";
import { STOCK_QUERY_KEY } from "@/lib/hooks/useStock";

/**
 * The Minimum level, editable in place: click it, type, Enter (or click away) saves; Escape cancels.
 * Saves through the same stock route as Adjust stock, so it is audited the same way.
 */
export function MinLevelCell({ productId, value, available, editable }: { productId: number; value: number; available: number; editable: boolean }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!editable) return <Num className="text-text-secondary">{value}</Num>;

  async function save() {
    if (draft === null) return;
    const n = Number(draft);
    if (draft.trim() === "" || !Number.isInteger(n) || n < 0) { toast.error("Enter a whole number, 0 or more"); return; }
    if (n === value) { setDraft(null); return; }
    setSaving(true);
    const res = await fetch(`/api/inventory/stock/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minBuffer: n }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { setSaving(false); toast.error(body.error ?? "Couldn't save the minimum"); return; }
    await queryClient.invalidateQueries({ queryKey: STOCK_QUERY_KEY });
    setSaving(false);
    setDraft(null);
    if (n > 0 && available < n) toast.warning(`Minimum saved. ${Math.max(0, available)} available is below it, so this product is in the Reorder queue`);
  }

  if (draft !== null) {
    return (
      <input
        autoFocus type="number" min={0} step={1} value={draft} disabled={saving}
        aria-label="Minimum level"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setDraft(null); }}
        className="w-16 rounded-md border border-brand-blue bg-white px-2 py-1 text-sm font-numeric tabular-nums focus:outline-none"
      />
    );
  }

  return (
    <button type="button" onClick={() => setDraft(String(value))} title="Click to change the minimum level"
      className="group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mx-1.5 hover:bg-surface-alt">
      <Num className={value > 0 ? "text-text-primary" : "text-text-muted"}>{value}</Num>
      <Pencil size={11} className="text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
    </button>
  );
}
