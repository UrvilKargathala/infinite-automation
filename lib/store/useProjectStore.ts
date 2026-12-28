import { create } from "zustand";
import { toast } from "sonner";
import type { Project, ProjectStage } from "@/types";
import { refreshDeals } from "@/lib/refreshDeals";
import { refreshArchitects } from "@/lib/hooks/useArchitects";

interface ProjectStore {
  projects: Project[];
  loaded: boolean;
  loading: boolean;
  fetchAll: () => Promise<void>;
  add: (project: Omit<Project, "id" | "quoteId" | "notes" | "createdAt" | "lastStageChange" | "confirmedAt">) => Promise<void>;
  update: (id: number, patch: Partial<Omit<Project, "id">>) => Promise<void>;
  remove: (id: number) => Promise<void>;
  setAll: (projects: Project[]) => void;
  updateStage: (id: number, stage: ProjectStage) => Promise<void>;
  /** Confirms the deal and takes its quote's products out of stock. Throws with a message if refused. */
  confirm: (id: number) => Promise<{ taken: number; waiting: number }>;
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  projects: [],
  loaded: false,
  loading: false,
  fetchAll: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    try {
      const res = await fetch("/api/projects");
      if (!res.ok) throw new Error("Failed to load projects");
      const projects = await res.json();
      set({ projects, loaded: true, loading: false });
    } catch {
      set({ loading: false, loaded: true });
      toast.error("Couldn't load projects. Check your connection and try again.");
    }
  },
  add: async (project) => {
    const res = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(project) });
    const created = await res.json();
    if (!res.ok) {
      toast.error(created.error ?? "Couldn't add the CRM record");
      throw new Error(created.error ?? "Couldn't add the CRM record");
    }
    set((s) => ({ projects: [...s.projects, created] }));
    refreshArchitects();
  },
  update: async (id, patch) => {
    const res = await fetch(`/api/projects/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const updated = await res.json();
    if (!res.ok) throw new Error(updated.error ?? "Couldn't update the project");
    set((s) => ({ projects: s.projects.map((p) => (p.id === id ? updated : p)) }));
    refreshArchitects();
  },
  remove: async (id) => {
    const prev = get().projects;
    set((s) => ({ projects: s.projects.filter((p) => p.id !== id) }));
    const res = await fetch(`/api/projects/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      set({ projects: prev });
      throw new Error("Failed to delete project");
    }
  },
  setAll: (projects) => set({ projects, loaded: true }),
  updateStage: async (id, stage) => {
    const before = get().projects.find((p) => p.id === id);
    const prevStage = before?.stage;
    set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, stage } : p)) }));
    try {
      const res = await fetch(`/api/projects/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stage }) });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error);
      set((s) => ({ projects: s.projects.map((p) => (p.id === id ? updated : p)) }));
      // Cancelling a confirmed deal put its stock back and closed its quote.
      if (before?.confirmedAt && !updated.confirmedAt) void refreshDeals();
    } catch {
      if (prevStage) set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, stage: prevStage } : p)) }));
      toast.error("Couldn't move the project — it's back where it was.");
    }
  },
  confirm: async (id) => {
    const res = await fetch(`/api/projects/${id}/confirm`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? "Couldn't confirm the project");
    void refreshDeals();
    return { taken: body.taken, waiting: body.waiting };
  },
}));
