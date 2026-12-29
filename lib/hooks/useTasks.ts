"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiSend } from "@/lib/apiSend";
import { baseOf, changedFields } from "@/lib/utils/changes";
import type { Task, TaskEvent, TaskInput, TaskStep } from "@/types";

export const TASKS_QUERY_KEY = ["tasks"];

async function load<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Couldn't load");
  return res.json();
}

/** Tasks the signed-in user gave or was given (admins: all), refreshed every 30s. */
export function useTasks() {
  const q = useQuery({ queryKey: TASKS_QUERY_KEY, queryFn: () => load<Task[]>("/api/tasks"), refetchInterval: 30_000 });
  return { tasks: q.data ?? [], isLoading: q.isLoading, isError: q.isError && !q.data, refetch: q.refetch };
}

export function useTaskEvents(id: number | null) {
  return useQuery({
    queryKey: ["task-events", id],
    queryFn: () => load<TaskEvent[]>(`/api/tasks/${id}/events`),
    enabled: id != null,
  });
}

const DONE: Record<TaskStep["action"], (t: Task) => string> = {
  submit: (t) => (t.status === "Done" ? `${t.number} is done` : `${t.number} sent to ${t.givenByActive ? t.givenByName : "the admins"} to check`),
  finalise: (t) => `${t.number} finalised`,
  sendBack: (t) => `${t.number} sent back${t.assignedToName ? ` to ${t.assignedToName}` : ". Pick someone new to do it"}`,
  cancel: (t) => `${t.number} cancelled`,
  reopen: (t) => `${t.number} reopened${t.assignedToName ? "" : ". Pick someone to do it"}`,
};

/** Give, edit, and take a step (submit / finalise / send back / cancel / reopen). Each refreshes the list and that task's history. */
export function useTaskActions() {
  const qc = useQueryClient();
  const refresh = (id?: number) => {
    qc.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
    if (id) qc.invalidateQueries({ queryKey: ["task-events", id] });
  };
  /** Shows the saved task at once, instead of after the next refresh. */
  const saved = (t: Task) => {
    qc.setQueryData<Task[]>(TASKS_QUERY_KEY, (prev = []) => (prev.some((x) => x.id === t.id) ? prev.map((x) => (x.id === t.id ? t : x)) : [t, ...prev]));
    refresh(t.id);
  };
  // A refusal usually means someone else got there first, so load what they did.
  const onError = (err: Error) => { toast.error(err.message); refresh(); };

  const create = useMutation({
    mutationFn: (d: TaskInput) => apiSend<Task>("POST", "/api/tasks", d),
    onSuccess: (t) => { saved(t); toast.success(t.assignedToId === t.givenById ? `${t.number} added to your tasks` : `${t.number} given to ${t.assignedToName}`); },
    onError,
  });
  const edit = useMutation({
    mutationFn: ({ opened, input }: { opened: Task; input: TaskInput }) => {
      const changes = changedFields<Task>(opened, input);
      return apiSend<Task>("PATCH", `/api/tasks/${opened.id}`, { action: "edit", ...changes, base: baseOf(opened, changes) });
    },
    onSuccess: (t) => { saved(t); toast.success(`${t.number} updated`); },
    onError,
  });
  const step = useMutation({
    mutationFn: ({ id, ...body }: { id: number } & TaskStep) => apiSend<Task>("PATCH", `/api/tasks/${id}`, body),
    onSuccess: (t, { action }) => { saved(t); toast.success(DONE[action](t)); },
    onError,
  });
  return { create, edit, step };
}
