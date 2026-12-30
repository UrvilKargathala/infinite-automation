import { create } from "zustand";
import { toast } from "sonner";
import { ApiError, apiSend, errorMessage } from "@/lib/apiSend";
import { sendOrToast } from "@/lib/sendOrToast";
import type { Product } from "@/types";

function normalizeCategory(raw: string): string {
  let v = raw.trim();
  v = v.replace(/Garrage/g, "Garage");
  v = v.replace(/Contoller/g, "Controller");
  v = v.replace(/Conroller/g, "Controller");
  v = v.replace(/Alarams/g, "Alarms");
  return v;
}

interface ProductStore {
  products: Product[];
  loaded: boolean;
  loading: boolean;
  fetchAll: () => Promise<void>;
  add: (p: Omit<Product, "id">) => Promise<void>;
  update: (id: number, patch: Partial<Omit<Product, "id">>) => Promise<void>;
  /** Resolves to the reason when something still uses the product and it was kept, or null once deleted. */
  remove: (id: number) => Promise<string | null>;
  bulkAdd: (items: Omit<Product, "id">[], filename?: string) => Promise<void>;
  setAll: (items: Product[]) => void;
  brands: () => string[];
  categories: () => string[];
  categoriesByBrand: (brand: string) => string[];
  brandsByCategory: (category: string) => string[];
  productsByBrandCategory: (brand: string, category: string) => Product[];
}

export const useProductStore = create<ProductStore>((set, get) => ({
  products: [],
  loaded: false,
  loading: false,
  fetchAll: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    try {
      const res = await fetch("/api/products");
      if (!res.ok) throw new Error("Failed to load products");
      const products = await res.json();
      set({ products, loaded: true, loading: false });
    } catch {
      set({ loading: false, loaded: true });
      toast.error("Couldn't load products. Check your connection and try again.");
    }
  },
  add: async (p) => {
    const created = await sendOrToast<Product>("POST", "/api/products", p);
    set((s) => ({ products: [...s.products, created] }));
  },
  update: async (id, patch) => {
    const updated = await sendOrToast<Product>("PATCH", `/api/products/${id}`, patch);
    set((s) => ({ products: s.products.map((p) => (p.id === id ? updated : p)) }));
  },
  remove: async (id) => {
    // The row leaves the list only once the server has deleted it.
    try {
      await apiSend("DELETE", `/api/products/${id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) return err.message;
      toast.error(errorMessage(err));
      throw err;
    }
    set((s) => ({ products: s.products.filter((p) => p.id !== id) }));
    return null;
  },
  bulkAdd: async (items, filename) => {
    const normalized = items.map((p) => ({ ...p, category: normalizeCategory(p.category) }));
    await sendOrToast("POST", "/api/products/bulk", { items: normalized, filename });
    const products = await fetch("/api/products").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (products) set({ products });
    else toast.warning("The products were imported, but the list couldn't refresh. Reload the page to see them.");
  },
  setAll: (items) => set({ products: items, loaded: true }),
  brands: () => [...new Set(get().products.map((p) => p.brand))].sort(),
  categories: () => [...new Set(get().products.map((p) => p.category))].sort(),
  categoriesByBrand: (brand) =>
    [...new Set(get().products.filter((p) => p.brand === brand).map((p) => p.category))].sort(),
  brandsByCategory: (category) =>
    [...new Set(get().products.filter((p) => p.category === category).map((p) => p.brand))].sort(),
  productsByBrandCategory: (brand, category) =>
    get().products.filter((p) => p.brand === brand && p.category === category && p.status === "Active"),
}));
