import { create } from "zustand";
import { toast } from "sonner";
import type { Customer, CustomerInput } from "@/types";
import { ApiError } from "@/lib/apiSend";
import { sendOrToast } from "@/lib/sendOrToast";
import { baseOf, changedFields } from "@/lib/utils/changes";
import { refreshArchitects } from "@/lib/hooks/useArchitects";
import { useProjectStore } from "@/lib/store/useProjectStore";

const byName = (a: Customer, b: Customer) => a.name.localeCompare(b.name);

interface CustomerStore {
  customers: Customer[];
  loaded: boolean;
  loading: boolean;
  fetchAll: () => Promise<void>;
  add: (customer: CustomerInput) => Promise<Customer>;
  /** Saves what differs from `opened`, the customer the user started from. Refused if someone changed the same fields. */
  update: (id: number, data: Partial<CustomerInput>, opened: Customer) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export const useCustomerStore = create<CustomerStore>((set, get) => ({
  customers: [],
  loaded: false,
  loading: false,
  fetchAll: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    try {
      const res = await fetch("/api/customers");
      if (!res.ok) throw new Error("Failed to load customers");
      const customers = await res.json();
      set({ customers, loaded: true, loading: false });
    } catch {
      set({ loading: false, loaded: true });
      toast.error("Couldn't load customers. Check your connection and try again.");
    }
  },
  add: async (customer) => {
    const created = await sendOrToast<Customer>("POST", "/api/customers", customer, "Couldn't add the customer");
    set((s) => ({ customers: [...s.customers, created].sort(byName) }));
    refreshArchitects();
    return created;
  },
  update: async (id, data, opened) => {
    // The server works the display name out from the first name and surname.
    const { name: _name, ...patch } = changedFields<Customer>(opened, data);
    if (Object.keys(patch).length === 0) return;
    try {
      const updated = await sendOrToast<Customer>("PATCH", `/api/customers/${id}`, { ...patch, base: baseOf(opened, patch) }, "Couldn't save the customer");
      set((s) => ({ customers: s.customers.map((c) => (c.id === id ? updated : c)).sort(byName) }));
      // The server renamed this customer's CRM records too.
      useProjectStore.setState((s) => ({ projects: s.projects.map((p) => (p.customerId === id && p.customerName !== updated.name ? { ...p, customerName: updated.name } : p)) }));
      refreshArchitects();
    } catch (err) {
      // Someone else got there first: load their version, so opening the customer again shows it.
      if (err instanceof ApiError && err.conflict) {
        const fresh = await fetch("/api/customers").then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (fresh) set({ customers: fresh });
      }
      throw err;
    }
  },
  remove: async (id) => {
    await sendOrToast("DELETE", `/api/customers/${id}`, undefined, "Couldn't delete the customer");
    set((s) => ({ customers: s.customers.filter((c) => c.id !== id) }));
    refreshArchitects();
  },
}));
