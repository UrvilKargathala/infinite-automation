import { NextResponse } from "next/server";
import { sql, withTransaction, HttpError } from "@/lib/db";
import { acceptDeal, announceDeal } from "@/lib/dealStock";
import { notifyQuoteStatus } from "@/lib/api/notifications";
import { assembleQuotes, replaceQuoteSections } from "@/lib/quotesDb";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logActions, type LogActionInput } from "@/lib/api/audit";
import { calcQuoteTotal, EMPTY_QUOTE_MESSAGE, hasItems } from "@/lib/utils/quote";
import { formatCurrency } from "@/lib/utils/currency";
import type { Quote } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const quoteRows = await sql`SELECT id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency FROM quotes ORDER BY id`;
  return NextResponse.json(await assembleQuotes(quoteRows));
}

export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  // `imported`: an Accepted quote from an Excel file is a past deal, so it doesn't touch today's stock.
  const { imported, ...body } = (await req.json()) as Omit<Quote, "id" | "number"> & { imported?: boolean };
  if (!body.customerId) return NextResponse.json({ error: "Customer is required" }, { status: 400 });
  if (!hasItems(body.sections)) return NextResponse.json({ error: EMPTY_QUOTE_MESSAGE }, { status: 400 });

  const save = () =>
    withTransaction(async (db) => {
      // Next number = the year's highest + 1. Counting rows would reuse a number once an older quote is deleted.
      const quoteRows = (await db.query(
        `INSERT INTO quotes (number, customer_id, client, date, valid_until, status, currency)
         SELECT $1::text || lpad(n::text, GREATEST(3, length(n::text)), '0'), $2, $3, $4, $5, $6, $7
           FROM (SELECT COALESCE(MAX(substring(number FROM '[0-9]+$')::int), 0) + 1 AS n FROM quotes WHERE starts_with(number, $1::text)) next
         RETURNING id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency`,
        [`IA-Q-${new Date().getFullYear()}-`, body.customerId, body.client, body.date, body.validUntil, body.status, body.currency ?? "INR"],
      )).rows;
      const quoteId = quoteRows[0].id as number;
      await replaceQuoteSections(db, quoteId, body.sections);
      return { quoteRows, deal: body.status === "Accepted" && !imported ? await acceptDeal(db, quoteId, me) : null };
    });

  let saved: Awaited<ReturnType<typeof save>> | undefined;
  try {
    for (let attempt = 1; !saved; attempt++) {
      try {
        saved = await save();
      } catch (err) {
        // Two people creating a quote at the same moment get the same number; the second one takes the next.
        if ((err as { constraint?: string }).constraint !== "quotes_number_key" || attempt === 5) throw err;
      }
    }
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  const { quoteRows, deal } = saved;

  const [assembled] = await assembleQuotes(quoteRows);

  const entries: LogActionInput[] = [];
  {
    const itemCount = assembled.sections.reduce((n, s) => n + s.items.length, 0);
    const { grandTotal } = calcQuoteTotal(assembled);
    entries.push({
      module: "Quote",
      action: "create",
      entityType: "quote",
      entityId: assembled.id,
      entityName: assembled.number,
      summary: `Created quote ${assembled.number} for ${assembled.client} — ${assembled.sections.length} sections, ${itemCount} items, total ${formatCurrency(grandTotal, assembled.currency)}`,
      changes: { after: { number: assembled.number, client: assembled.client, date: assembled.date, validUntil: assembled.validUntil, status: assembled.status, sectionCount: assembled.sections.length, itemCount, grandTotal } },
      actor: me,
    });
  }

  await Promise.all([
    deal ? announceDeal(deal, me, entries) : logActions(entries),
    assembled.status === "Accepted" && !imported ? notifyQuoteStatus({ id: assembled.id, number: assembled.number }, "Accepted", me.id) : undefined,
  ]);

  return NextResponse.json({ ...assembled, ...(deal ? { stock: { taken: deal.taken, waiting: deal.waiting } } : {}) }, { status: 201 });
}
