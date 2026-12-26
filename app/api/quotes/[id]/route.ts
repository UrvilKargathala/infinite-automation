import { plural } from "@/lib/utils/plural";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { assembleQuotes, replaceQuoteSections } from "@/lib/quotesDb";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { can } from "@/lib/utils/permissions";
import { logAction, diffFields } from "@/lib/api/audit";
import { notifyQuoteStatus } from "@/lib/api/notifications";
import { calcQuoteTotal } from "@/lib/utils/quote";
import { formatCurrency } from "@/lib/utils/currency";
import type { Quote, Section } from "@/types";

/** Human-readable per-section item add/remove lines, e.g. "Section 1 (Ground Floor): added item Smart Locks x 4". */
function describeSectionChanges(before: Section[], after: Section[]): string[] {
  const lines: string[] = [];
  const beforeByName = new Map(before.map((s) => [s.name, s]));
  const afterByName = new Map(after.map((s) => [s.name, s]));

  after.forEach((sec, i) => {
    const prev = beforeByName.get(sec.name);
    if (!prev) {
      lines.push(`Section ${i + 1} (${sec.name || "Untitled"}): new section with ${plural(sec.items.length, "item")}`);
      return;
    }
    const prevIds = new Set(prev.items.map((it) => it.id));
    const nextIds = new Set(sec.items.map((it) => it.id));
    const added = sec.items.filter((it) => !prevIds.has(it.id));
    const removed = prev.items.filter((it) => !nextIds.has(it.id));
    for (const it of added) lines.push(`Section ${i + 1} (${sec.name || "Untitled"}): added item ${it.name} x ${it.qty}`);
    for (const it of removed) lines.push(`Section ${i + 1} (${sec.name || "Untitled"}): removed item ${it.name} x ${it.qty}`);
  });
  before.forEach((sec) => {
    if (!afterByName.has(sec.name)) lines.push(`Removed section ${sec.name || "Untitled"} (${plural(sec.items.length, "item")})`);
  });

  return lines;
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const me = await getCurrentAppUser();
  const id = Number(params.id);
  const body = (await req.json()) as Partial<Quote>;

  const existing = await sql`SELECT id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency FROM quotes WHERE id = ${id}`;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [current] = await assembleQuotes(existing);
  const merged = { ...current, ...body };

  const quoteRows = await sql`
    UPDATE quotes SET customer_id = ${merged.customerId}, client = ${merged.client}, date = ${merged.date},
      valid_until = ${merged.validUntil}, status = ${merged.status}, currency = ${merged.currency ?? "INR"}
    WHERE id = ${id}
    RETURNING id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency
  `;
  if (body.sections) await replaceQuoteSections(id, body.sections);

  const [assembled] = await assembleQuotes(quoteRows);

  if (me) {
    const headerBefore = { client: current.client, date: current.date, validUntil: current.validUntil, status: current.status };
    const headerAfter = { client: assembled.client, date: assembled.date, validUntil: assembled.validUntil, status: assembled.status };
    const headerChanges = diffFields(headerBefore, headerAfter);
    const sectionLines = body.sections ? describeSectionChanges(current.sections, assembled.sections) : [];

    if (headerChanges || sectionLines.length > 0) {
      const changedKeys = Object.keys(headerChanges?.after ?? {});
      const isStatusOnly = sectionLines.length === 0 && changedKeys.length === 1 && changedKeys[0] === "status";
      let summary = `Updated quote ${assembled.number}`;
      if (isStatusOnly) {
        summary = `Changed quote ${assembled.number} status from ${current.status} to ${assembled.status}`;
      } else if (sectionLines.length > 0) {
        summary = `Updated quote ${assembled.number} — ${sectionLines.join(", ")}`;
      }
      await logAction({
        module: "Quote",
        action: isStatusOnly ? "status_change" : "update",
        entityType: "quote",
        entityId: assembled.id,
        entityName: assembled.number,
        summary,
        changes: headerChanges,
        metadata: sectionLines.length > 0 ? { sectionChanges: sectionLines } : undefined,
        actor: me,
      });
    }

    if (current.status !== assembled.status && (assembled.status === "Accepted" || assembled.status === "Rejected")) {
      await notifyQuoteStatus({ id: assembled.id, number: assembled.number }, assembled.status, me.id);
    }
  }

  return NextResponse.json(assembled);
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "deleteQuote")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid quote id" }, { status: 400 });
  // A confirmed CRM deal holds stock against this quote; deleting it would orphan the reservation and the order slip.
  const locked = await sql`SELECT customer_name FROM projects WHERE quote_id = ${id} AND confirmed_at IS NOT NULL LIMIT 1`;
  if (locked.length) {
    return NextResponse.json({ error: `This quote is confirmed on the CRM record "${locked[0].customer_name}". Cancel that record first.` }, { status: 409 });
  }
  const existing = await sql`SELECT id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency FROM quotes WHERE id = ${id}`;
  const [toDelete] = existing.length > 0 ? await assembleQuotes(existing) : [null];
  await sql`DELETE FROM quotes WHERE id = ${id}`;

  if (toDelete) {
    const { grandTotal } = calcQuoteTotal(toDelete);
    await logAction({
      module: "Quote",
      action: "delete",
      entityType: "quote",
      entityId: toDelete.id,
      entityName: toDelete.number,
      summary: `Deleted quote ${toDelete.number} (client: ${toDelete.client}, total: ${formatCurrency(grandTotal, toDelete.currency)})`,
      changes: { before: { number: toDelete.number, client: toDelete.client, status: toDelete.status, grandTotal } },
      actor: me,
    });
  }

  return NextResponse.json({ ok: true });
}
