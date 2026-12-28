import { NextResponse } from "next/server";
import { withTransaction, HttpError } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { notifyQuoteStatus } from "@/lib/api/notifications";
import { acceptDeal, announceDeal } from "@/lib/dealStock";

/**
 * Confirms a CRM record: the same thing as marking its quote Accepted on the Quote page (see acceptDeal). A record
 * still in an earlier stage moves to Confirm Order; one already at or past it stays put.
 */
export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = Number(params.id);

  try {
    const deal = await withTransaction(async (db) => {
      // Not locked here: acceptDeal locks the quote first, then this project.
      const [p] = (await db.query(`SELECT quote_id, stage, confirmed_at FROM projects WHERE id = $1`, [id])).rows;
      if (!p) throw new HttpError(404, "Project not found");
      if (p.confirmed_at) throw new HttpError(409, "This project is already confirmed");
      if (p.stage === "Cancelled") throw new HttpError(409, "A cancelled project can't be confirmed");
      if (!p.quote_id) throw new HttpError(400, "Link a quote to this project before confirming it");
      return acceptDeal(db, p.quote_id, me, id);
    });
    if (!deal) throw new HttpError(409, "This project is already confirmed");

    await Promise.all([
      announceDeal(deal, me),
      deal.project.quoteId ? notifyQuoteStatus({ id: deal.project.quoteId, number: deal.quoteNumber }, "Accepted", me.id) : undefined,
    ]);
    return NextResponse.json({ ...deal.project, taken: deal.taken, waiting: deal.waiting });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
