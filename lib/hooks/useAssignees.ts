"use client";

import { useEffect, useMemo } from "react";
import { useUserStore } from "@/lib/store/useUserStore";
import { useAuthStore } from "@/lib/store/useAuthStore";

/**
 * Names a ticket or CRM record can be assigned to: every Active user's full name (records store the
 * assignee as a name). `current` — the record's existing assignee — is kept in the list even if that
 * person is no longer an active user, so opening an old record never silently changes its assignee.
 * `defaultName` is the signed-in user when they are active, else the first active user.
 */
export function useAssignees(current?: string) {
  const users = useUserStore((s) => s.users);
  const fetchUsers = useUserStore((s) => s.fetchAll);
  const me = useAuthStore((s) => s.user);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const active = useMemo(() => users.filter((u) => u.status === "Active").map((u) => u.fullName), [users]);
  const names = useMemo(() => (current && !active.includes(current) ? [current, ...active] : active), [active, current]);
  const defaultName = me && active.includes(me.fullName) ? me.fullName : active[0] ?? "";

  return { names, defaultName };
}
