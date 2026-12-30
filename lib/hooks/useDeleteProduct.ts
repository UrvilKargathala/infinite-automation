"use client";

import { toast } from "sonner";
import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { useProductStore } from "@/lib/store/useProductStore";
import type { Product } from "@/types";

/**
 * Deletes a product after warning what goes with it. If a kit, purchase order or order still uses it, says which and
 * offers to archive it instead. Archiving sets it to Inactive: hidden from the product list, new quotes and kits.
 */
export function useDeleteProduct(): (p: Product) => Promise<void> {
  const remove = useProductStore((s) => s.remove);
  const update = useProductStore((s) => s.update);

  async function archive(p: Product) {
    await update(p.id, { status: "Inactive" });
    toast.success(`${p.name} archived`, {
      // The store has already shown why if this fails.
      action: { label: "Undo", onClick: () => void update(p.id, { status: "Active" }).catch(() => undefined) },
    });
  }

  return async (p) => {
    const ok = await confirmDialog({
      title: `Delete "${p.name}"?`,
      message: "Its prices and stock history are deleted too. This can't be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const blocked = await remove(p.id);
      if (!blocked) {
        toast.success(`${p.name} deleted`);
        return;
      }
      const archived = p.status === "Inactive";
      const yes = await confirmDialog({
        title: `"${p.name}" can't be deleted`,
        message: `${blocked}\n\n${archived ? "It is already archived, so it's hidden from new quotes and kits." : "You can archive it instead. It's hidden from the product list, new quotes and kits, and past records stay correct."}`,
        confirmLabel: archived ? "OK" : "Archive product",
      });
      if (yes && !archived) await archive(p);
    } catch {
      // The store has already shown why.
    }
  };
}
