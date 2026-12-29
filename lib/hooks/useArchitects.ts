"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Architect, ArchitectInput } from "@/types";
import { apiSend } from "@/lib/apiSend";
import { queryClient } from "@/lib/queryClient";

export const ARCHITECTS_QUERY_KEY = ["architects"];

/**
 * Re-read the directory. Call after any save that can add an architect or change its counts — customer
 * and CRM saves add a newly typed name server-side (ensureArchitect) and change the Customers/CRM columns.
 */
export function refreshArchitects() {
  return queryClient.invalidateQueries({ queryKey: ARCHITECTS_QUERY_KEY });
}

async function fetchArchitects(): Promise<Architect[]> {
  const res = await fetch("/api/architects");
  if (!res.ok) throw new Error("Couldn't load architects");
  return res.json();
}

/** The architect directory, plus add / update / remove that refresh it. */
export function useArchitects() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ARCHITECTS_QUERY_KEY, queryFn: fetchArchitects, staleTime: 60_000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ARCHITECTS_QUERY_KEY });
  return {
    architects: q.data ?? [],
    isLoading: q.isLoading,
    isError: q.isError,
    add: async (a: ArchitectInput) => { const r = await apiSend<Architect>("POST", "/api/architects", a); await refresh(); return r; },
    update: async (id: number, a: ArchitectInput) => { const r = await apiSend<Architect>("PATCH", `/api/architects/${id}`, a); await refresh(); return r; },
    remove: async (id: number) => { await apiSend("DELETE", `/api/architects/${id}`); await refresh(); },
  };
}
