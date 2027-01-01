import { NextResponse } from "next/server";
import { sql, withTransaction } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logActions } from "@/lib/api/audit";
import { assembleQuotes, insertQuote, quoteCreatedEntry, retryOnSameNumber } from "@/lib/quotesDb";
import { yearIn } from "@/lib/utils/isoDate";
import { quoteProblem } from "@/lib/utils/quote";
import type { Quote } from "@/types";

/**
 * Excel import: every quote in the file is added, or none is, so a failure can't leave half a file behind to be
 * imported twice. An Accepted quote from a file is a past deal, so it doesn't touch today's stock.
 */
export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { quotes } = (await req.json()) as { quotes: Omit<Quote, "id" | "number">[] };
  if (!Array.isArray(quotes) || quotes.length === 0) return NextResponse.json({ error: "No quotes to import" }, { status: 400 });

  const known = new Set((await sql`SELECT id FROM customers WHERE id = ANY(${quotes.map((q) => q.customerId ?? 0)})`).map((r) => r.id as number));
  for (const q of quotes) {
    const { date, validUntil, status, currency, installCharge, sections } = q;
    const problem = !q.customerId || !known.has(q.customerId) ? "this client isn't in Customers" : quoteProblem({ date: date ?? "", validUntil: validUntil ?? "", status, currency, installCharge, sections: sections ?? [] });
    if (problem) return NextResponse.json({ error: `${q.client}: ${problem}. Nothing was imported.` }, { status: 400 });
  }

  const rows = await retryOnSameNumber(() => withTransaction(async (db) => {
    const added: Record<string, unknown>[] = [];
    for (const q of quotes) added.push(await insertQuote(db, q, yearIn(me.timeZone)));
    return added;
  }));
  const saved = await assembleQuotes(rows);
  await logActions(saved.map((q) => quoteCreatedEntry(q, me)));
  return NextResponse.json({ quotes: saved }, { status: 201 });
}
