"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiSend } from "@/lib/apiSend";
import type { Kit, KitInput } from "@/types";

export const KITS_QUERY_KEY = ["kits"];

async function load<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Couldn't load");
  return res.json();
}

export function useKits() {
  const q = useQuery({ queryKey: KITS_QUERY_KEY, queryFn: () => load<Kit[]>("/api/kits") });
  return { kits: q.data ?? [], isLoading: q.isLoading };
}

export function useKitActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: KITS_QUERY_KEY });
  const onError = (e: Error) => toast.error(e.message);
  return {
    create: useMutation({ mutationFn: (k: KitInput) => apiSend<Kit>("POST", "/api/kits", k), onSuccess: (k) => { refresh(); toast.success(`Kit ${k.name} created`); }, onError }),
    update: useMutation({ mutationFn: ({ id, ...k }: KitInput & { id: number }) => apiSend<Kit>("PATCH", `/api/kits/${id}`, k), onSuccess: (k) => { refresh(); toast.success(`Kit ${k.name} saved`); }, onError }),
    remove: useMutation({ mutationFn: (id: number) => apiSend("DELETE", `/api/kits/${id}`), onSuccess: () => { refresh(); toast.success("Kit deleted"); }, onError }),
    importKits: useMutation({
      mutationFn: (kits: unknown[]) => apiSend<{ imported: number; skipped: { sku: string; reason: string }[] }>("POST", "/api/kits/import", { kits }),
      onSuccess: () => refresh(),
      onError,
    }),
  };
}
