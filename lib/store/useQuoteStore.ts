import { create } from "zustand";
import { toast } from "sonner";
import { refreshDeals } from "@/lib/refreshDeals";
import type { Quote } from "@/types";

/** What saving a quote did to stock, when it did anything: units taken / still waiting, or units put back. */
export interface QuoteStockChange { taken?: number; waiting?: number; returned?: number }

interface QuoteStore {
  quotes: Quote[];
  loaded: boolean;
  loading: boolean;
  fetchAll: () => Promise<void>;
  /** `imported` marks a quote from an Excel file: an Accepted one is a past deal and leaves stock alone. */
  add: (q: Omit<Quote, "id" | "number">, imported?: boolean) => Promise<QuoteStockChange | undefined>;
  update: (id: number, patch: Partial<Quote>) => Promise<QuoteStockChange | undefined>;
  remove: (id: number) => Promise<void>;
  setAll: (quotes: Quote[]) => void;
}

export const useQuoteStore = create<QuoteStore>((set, get) => ({
  quotes: [],
  loaded: false,
  loading: false,
  fetchAll: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    try {
      const res = await fetch("/api/quotes");
      if (!res.ok) throw new Error("Failed to load quotes");
      const quotes = await res.json();
      set({ quotes, loaded: true, loading: false });
    } catch {
      set({ loading: false, loaded: true });
      toast.error("Couldn't load quotes. Check your connection and try again.");
    }
  },
  add: async (q, imported) => {
    const res = await fetch("/api/quotes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...q, imported }) });
    const { stock, ...created } = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((created as { error?: string }).error ?? "Failed to create quote");
    set((s) => ({ quotes: [...s.quotes, created as Quote] }));
    if (stock) void refreshDeals();
    return stock as QuoteStockChange | undefined;
  },
  update: async (id, patch) => {
    const res = await fetch(`/api/quotes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const { stock, ...updated } = await res.json().catch(() => ({}));
    // Don't let an error body replace the quote in the list.
    if (!res.ok) throw new Error((updated as { error?: string }).error ?? "Failed to update quote");
    set((s) => ({ quotes: s.quotes.map((q) => (q.id === id ? (updated as Quote) : q)) }));
    if (stock) void refreshDeals();
    return stock as QuoteStockChange | undefined;
  },
  remove: async (id) => {
    const prev = get().quotes;
    set((s) => ({ quotes: s.quotes.filter((q) => q.id !== id) }));
    const res = await fetch(`/api/quotes/${id}`, { method: "DELETE" });
    if (!res.ok) {
      set({ quotes: prev });
      const body = await res.json().catch(() => ({}));
      toast.error(body.error ?? "You don't have permission to do that");
      throw new Error(body.error ?? "Failed to delete quote");
    }
  },
  setAll: (quotes) => set({ quotes, loaded: true }),
}));
