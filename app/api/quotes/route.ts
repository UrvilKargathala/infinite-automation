import { NextResponse } from "next/server";
import { sql, withTransaction, HttpError } from "@/lib/db";
import { acceptDeal, announceDeal } from "@/lib/dealStock";
import { notifyQuoteStatus } from "@/lib/api/notifications";
import { assembleQuotes, insertQuote, quoteCreatedEntry, retryOnSameNumber } from "@/lib/quotesDb";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logActions } from "@/lib/api/audit";
import { yearIn } from "@/lib/utils/isoDate";
import { quoteProblem } from "@/lib/utils/quote";
import type { Quote } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const quoteRows = await sql`SELECT id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency, install_charge FROM quotes ORDER BY id`;
  return NextResponse.json(await assembleQuotes(quoteRows));
}

export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = (await req.json()) as Omit<Quote, "id" | "number">;
  if (!body.customerId) return NextResponse.json({ error: "Customer is required" }, { status: 400 });
  const { date, validUntil, status, sections = [], currency, installCharge } = body;
  const problem = quoteProblem({ date: date ?? "", validUntil: validUntil ?? "", status, sections, installCharge, ...(currency ? { currency } : {}) });
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  let saved;
  try {
    saved = await retryOnSameNumber(() => withTransaction(async (db) => {
      const row = await insertQuote(db, body, yearIn(me.timeZone));
      return { row, deal: body.status === "Accepted" ? await acceptDeal(db, row.id as number, me) : null };
    }));
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  const { row, deal } = saved;
  const [assembled] = await assembleQuotes([row]);
  const entries = [quoteCreatedEntry(assembled, me)];

  await Promise.all([
    deal ? announceDeal(deal, me, entries) : logActions(entries),
    assembled.status === "Accepted" ? notifyQuoteStatus({ id: assembled.id, number: assembled.number }, "Accepted", me.id) : undefined,
  ]);

  return NextResponse.json({ ...assembled, ...(deal ? { stock: { taken: deal.taken, waiting: deal.waiting } } : {}) }, { status: 201 });
}
