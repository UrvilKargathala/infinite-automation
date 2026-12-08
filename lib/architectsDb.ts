import { sql } from "@/lib/db";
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

/** A name typed on a customer or CRM record joins the Architects directory if it isn't there yet (server only). */
export async function ensureArchitect(name: string | null | undefined): Promise<void> {
  const n = name?.trim();
  if (!n) return;
  await sql`INSERT INTO architects (name) VALUES (${n}) ON CONFLICT ((lower(name))) DO NOTHING`;
}
