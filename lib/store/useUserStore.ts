import { create } from "zustand";
import { toast } from "sonner";
import { sendOrToast } from "@/lib/sendOrToast";
import type { User, UserInput } from "@/types";

interface UserStore {
  users: User[];
  loaded: boolean;
  loading: boolean;
  fetchAll: () => Promise<void>;
  add: (u: UserInput) => Promise<void>;
  update: (id: number, patch: Partial<UserInput>) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export const useUserStore = create<UserStore>((set, get) => ({
  users: [],
  loaded: false,
  loading: false,
  fetchAll: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    try {
      const res = await fetch("/api/users");
      if (!res.ok) throw new Error("Failed to load users");
      const users = await res.json();
      set({ users, loaded: true, loading: false });
    } catch {
      set({ loading: false, loaded: true });
      toast.error("Couldn't load users. Check your connection and try again.");
    }
  },
  add: async (u) => {
    const created = await sendOrToast<User>("POST", "/api/users", u);
    set((s) => ({ users: [...s.users, created] }));
  },
  update: async (id, patch) => {
    const updated = await sendOrToast<User>("PATCH", `/api/users/${id}`, patch);
    set((s) => ({ users: s.users.map((u) => (u.id === id ? updated : u)) }));
  },
  remove: async (id) => {
    const removed = get().users.find((u) => u.id === id);
    set((s) => ({ users: s.users.filter((u) => u.id !== id) }));
    try {
      await sendOrToast("DELETE", `/api/users/${id}`);
    } catch (err) {
      if (removed) set((s) => ({ users: [...s.users, removed].sort((a, b) => a.id - b.id) }));
      throw err;
    }
  },
}));
