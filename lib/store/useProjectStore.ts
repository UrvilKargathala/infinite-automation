import { create } from "zustand";
import { toast } from "sonner";
import type { Project, ProjectStage } from "@/types";
import { ApiError, apiSend, errorMessage } from "@/lib/apiSend";
import { sendOrToast } from "@/lib/sendOrToast";
import { baseOf } from "@/lib/utils/changes";
import { refreshDeals } from "@/lib/refreshDeals";
import { refreshArchitects } from "@/lib/hooks/useArchitects";

interface ProjectStore {
  projects: Project[];
  loaded: boolean;
  loading: boolean;
  fetchAll: () => Promise<void>;
  add: (project: Omit<Project, "id" | "quoteId" | "notes" | "createdAt" | "lastStageChange" | "confirmedAt">) => Promise<void>;
  /** `opened` = the record the user started from. Refused if someone else changed one of the same fields since. */
  update: (id: number, patch: Partial<Omit<Project, "id">>, opened: Project) => Promise<void>;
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
    const created = await sendOrToast<Project>("POST", "/api/projects", project, "Couldn't add the CRM record");
    set((s) => ({ projects: [...s.projects, created] }));
    refreshArchitects();
  },
  update: async (id, patch, opened) => {
    try {
      const updated = await apiSend<Project>("PATCH", `/api/projects/${id}`, { ...patch, base: baseOf(opened, patch) }, "Couldn't update the CRM record");
      set((s) => ({ projects: s.projects.map((p) => (p.id === id ? updated : p)) }));
      refreshArchitects();
    } catch (err) {
      if (err instanceof ApiError && err.conflict) void refreshDeals();
      throw err;
    }
  },
  remove: async (id) => {
    const removed = get().projects.find((p) => p.id === id);
    set((s) => ({ projects: s.projects.filter((p) => p.id !== id) }));
    try {
      await apiSend("DELETE", `/api/projects/${id}`, undefined, "Couldn't delete the CRM record");
    } catch (err) {
      if (removed) set((s) => ({ projects: [...s.projects, removed].sort((a, b) => a.id - b.id) }));
      throw err;
    }
  },
  setAll: (projects) => set({ projects, loaded: true }),
  updateStage: async (id, stage) => {
    const before = get().projects.find((p) => p.id === id);
    if (!before) return;
    set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, stage } : p)) }));
    try {
      const updated = await apiSend<Project>("PATCH", `/api/projects/${id}`, { stage, base: { stage: before.stage } }, "Couldn't move the card");
      set((s) => ({ projects: s.projects.map((p) => (p.id === id ? updated : p)) }));
      // Cancelling a confirmed deal put its stock back and closed its quote.
      if (before.confirmedAt && !updated.confirmedAt) void refreshDeals();
    } catch (err) {
      set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, stage: before.stage } : p)) }));
      const conflict = err instanceof ApiError && err.conflict;
      if (conflict) void refreshDeals();
      toast.error(conflict ? "Someone else moved this card first. The board now shows where it is." : `${errorMessage(err)} The card is back where it was.`);
    }
  },
  confirm: async (id) => {
    const { taken, waiting } = await apiSend<{ taken: number; waiting: number }>("POST", `/api/projects/${id}/confirm`, undefined, "Couldn't confirm the project");
    void refreshDeals();
    return { taken, waiting };
  },
}));
