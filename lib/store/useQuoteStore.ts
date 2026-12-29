import { create } from "zustand";
import { toast } from "sonner";
import { ApiError, apiSend } from "@/lib/apiSend";
import { sendOrToast } from "@/lib/sendOrToast";
import { refreshDeals } from "@/lib/refreshDeals";
import type { Quote } from "@/types";

/** What saving a quote did to stock, when it did anything: units taken / still waiting, or units put back. */
export interface QuoteStockChange { taken?: number; waiting?: number; returned?: number }
/** The quote as the server saved it. */
export interface QuoteSaved { quote: Quote; stock?: QuoteStockChange }

interface QuoteStore {
  quotes: Quote[];
  loaded: boolean;
  loading: boolean;
  fetchAll: () => Promise<void>;
  add: (q: Omit<Quote, "id" | "number">) => Promise<QuoteSaved>;
  /** Quotes from an Excel file: all are added or none is, and an Accepted one is a past deal that leaves stock alone. */
  importAll: (quotes: Omit<Quote, "id" | "number">[]) => Promise<void>;
  /** `opened` = the quote as the user opened it (default: the one in the list). Refused if someone changed it since. */
  update: (id: number, patch: Partial<Quote>, opened?: Partial<Quote>) => Promise<QuoteSaved>;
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
  add: async (q) => {
    const { stock, ...created } = await apiSend<Quote & { stock?: QuoteStockChange }>("POST", "/api/quotes", q, "Couldn't create the quote");
    set((s) => ({ quotes: [...s.quotes, created] }));
    if (stock) void refreshDeals();
    return { quote: created, stock };
  },
  importAll: async (quotes) => {
    const body = await apiSend<{ quotes: Quote[] }>("POST", "/api/quotes/import", { quotes }, "Couldn't import the quotes. Nothing was imported.");
    set((s) => ({ quotes: [...s.quotes, ...body.quotes] }));
  },
  update: async (id, patch, opened) => {
    const base = opened ?? get().quotes.find((q) => q.id === id) ?? {};
    try {
      const { stock, ...updated } = await apiSend<Quote & { stock?: QuoteStockChange }>("PATCH", `/api/quotes/${id}`, { ...patch, base }, "Couldn't save the quote");
      set((s) => ({ quotes: s.quotes.map((q) => (q.id === id ? updated : q)) }));
      if (stock) void refreshDeals();
      return { quote: updated, stock };
    } catch (err) {
      // Someone else got there first: load their version, so opening the quote again shows it.
      if (err instanceof ApiError && err.conflict) void refreshDeals();
      throw err;
    }
  },
  remove: async (id) => {
    const removed = get().quotes.find((q) => q.id === id);
    set((s) => ({ quotes: s.quotes.filter((q) => q.id !== id) }));
    try {
      await sendOrToast("DELETE", `/api/quotes/${id}`, undefined, "Couldn't delete the quote");
    } catch (err) {
      if (removed) set((s) => ({ quotes: [...s.quotes, removed].sort((a, b) => a.id - b.id) }));
      throw err;
    }
  },
  setAll: (quotes) => set({ quotes, loaded: true }),
}));
