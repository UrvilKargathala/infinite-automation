import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { verifySession, SESSION_COOKIE } from "@/lib/session";
import { CURRENCIES, DEFAULT_CURRENCY, isCurrencyCode } from "@/lib/utils/currency";
import type { Role } from "@/types";

/** Resolves the signed-in session cookie to its Active `users` row, or null. `timeZone` is the header clock's zone, set by their currency. */
export async function getCurrentAppUser(): Promise<{ id: number; fullName: string; role: Role; timeZone: string } | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;
  if (!session) return null;

  const rows = await sql`SELECT id, full_name, role, currency FROM users WHERE id = ${session.userId} AND status = 'Active'`;
  if (rows.length === 0) return null;
  const { currency } = rows[0];
  return {
    id: rows[0].id as number, fullName: rows[0].full_name as string, role: rows[0].role as Role,
    timeZone: CURRENCIES[isCurrencyCode(currency) ? currency : DEFAULT_CURRENCY].timeZone,
  };
}
