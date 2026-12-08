import { sql } from "@/lib/db";
import { logAction } from "@/lib/api/audit";
import type { Architect, ArchitectInput } from "@/types";

export function toArchitect(row: Record<string, unknown>): Architect {
  return {
    id: Number(row.id),
    name: row.name as string,
    firm: (row.firm as string) ?? "",
    phone: (row.phone as string) ?? "",
    email: (row.email as string) ?? "",
    city: (row.city as string) ?? "",
    state: (row.state as string) ?? "",
    notes: (row.notes as string) ?? "",
    createdAt: String(row.created_at),
  };
}

/** Trimmed copy of a request body; name is required by the caller. */
export function cleanArchitect(body: Partial<ArchitectInput>): ArchitectInput {
  const t = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return { name: t(body.name), firm: t(body.firm), phone: t(body.phone), email: t(body.email), city: t(body.city), state: t(body.state), notes: t(body.notes) };
}

/**
 * A name typed on a customer or CRM record joins the Architects directory if it isn't there yet (server only).
 * A newly added name is written to the audit log like any other architect create; `from` says which record
 * brought it in (e.g. "customer Rahul Verma").
 */
export async function ensureArchitect(name: string | null | undefined, from?: string): Promise<void> {
  const n = name?.trim();
  if (!n) return;
  const rows = await sql`INSERT INTO architects (name) VALUES (${n}) ON CONFLICT ((lower(name))) DO NOTHING RETURNING id, name`;
  if (rows.length === 0) return;
  await logAction({
    module: "CRM", action: "create", entityType: "architect", entityId: Number(rows[0].id), entityName: rows[0].name as string,
    summary: `Added architect ${rows[0].name}${from ? ` (from ${from})` : ""}`,
    changes: { after: { name: rows[0].name } },
  });
}
