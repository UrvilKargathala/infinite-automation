import type { PoolClient } from "@neondatabase/serverless";
import { sql } from "@/lib/db";
import type { LogActionInput } from "@/lib/api/audit";
import type { Quote, Section, QuoteItem, QuoteKitComponent, Role } from "@/types";
import { formatCurrency, type CurrencyCode } from "@/lib/utils/currency";
import { calcQuoteTotal } from "@/lib/utils/quote";

export async function assembleQuotes(quoteRows: Record<string, unknown>[]): Promise<Quote[]> {
  if (quoteRows.length === 0) return [];
  const quoteIds = quoteRows.map((q) => q.id as number);
  const [sectionRows, itemRows] = await Promise.all([
    sql`SELECT * FROM quote_sections WHERE quote_id = ANY(${quoteIds}) ORDER BY position`,
    sql`SELECT * FROM quote_items WHERE section_id IN (SELECT id FROM quote_sections WHERE quote_id = ANY(${quoteIds})) ORDER BY position`,
  ]);

  const itemsBySection = new Map<string, QuoteItem[]>();
  for (const it of itemRows) {
    const sid = it.section_id as string;
    const list = itemsBySection.get(sid) ?? [];
    list.push({
      id: it.id as string,
      productId: (it.product_id as number) ?? null,
      ...(it.kit_components ? { kitId: (it.kit_id as number) ?? null, kitSku: (it.kit_sku as string) ?? "", components: it.kit_components as QuoteKitComponent[] } : {}),
      name: it.name as string,
      category: it.category as string,
      brand: it.brand as string,
      description: (it.description as string) ?? "",
      qty: it.qty as number,
      price: Number(it.price),
      discount: Number(it.discount),
    });
    itemsBySection.set(sid, list);
  }

  const sectionsByQuote = new Map<number, Section[]>();
  for (const s of sectionRows) {
    const qid = s.quote_id as number;
    const list = sectionsByQuote.get(qid) ?? [];
    list.push({ id: s.id as string, name: s.name as string, items: itemsBySection.get(s.id as string) ?? [] });
    sectionsByQuote.set(qid, list);
  }

  return quoteRows.map((q) => ({
    id: q.id as number,
    number: q.number as string,
    clientId: q.client_id as number | null,
    customerId: (q.customer_id as number) ?? null,
    client: q.client as string,
    date: q.date as string,
    validUntil: q.valid_until as string,
    status: q.status as Quote["status"],
    currency: (q.currency as CurrencyCode) ?? "INR",
    installCharge: Number(q.install_charge ?? 0),
    sections: sectionsByQuote.get(q.id as number) ?? [],
  }));
}

/**
 * Rewrites a quote's sections and items. Run it inside a transaction, so a failure part-way can't lose items.
 * All rows go in one statement, so a long quote saves as fast as a short one.
 */
export async function replaceQuoteSections(db: PoolClient, quoteId: number, sections: Section[]) {
  await db.query(`DELETE FROM quote_sections WHERE quote_id = $1`, [quoteId]);
  if (sections.length === 0) return;
  const sectionRows = sections.map((s, position) => ({ id: s.id, name: s.name, position }));
  const itemRows = sections.flatMap((s) => s.items.map((it, position) => {
    const kit = it.components;
    return {
      id: it.id, section_id: s.id, product_id: kit ? null : it.productId,
      kit_id: kit ? it.kitId ?? null : null, kit_sku: kit ? it.kitSku ?? "" : null, kit_components: kit ?? null,
      name: it.name, category: it.category, brand: it.brand, description: it.description,
      qty: it.qty, price: it.price, discount: it.discount, position,
    };
  }));
  await db.query(
    `WITH s AS (
       INSERT INTO quote_sections (id, quote_id, name, position)
       SELECT id, $1::int, name, position FROM jsonb_to_recordset($2::jsonb) AS r(id text, name text, position int)
     )
     INSERT INTO quote_items (id, section_id, product_id, kit_id, kit_sku, kit_components, name, category, brand, description, qty, price, discount, position)
     SELECT r.id, r.section_id, r.product_id, (SELECT k.id FROM kits k WHERE k.id = r.kit_id), r.kit_sku, r.kit_components,
            r.name, r.category, r.brand, r.description, r.qty, r.price, r.discount, r.position
       FROM jsonb_to_recordset($3::jsonb) AS r(id text, section_id text, product_id int, kit_id int, kit_sku text, kit_components jsonb,
            name text, category text, brand text, description text, qty int, price numeric, discount numeric, position int)`,
    [quoteId, JSON.stringify(sectionRows), JSON.stringify(itemRows)],
  );
}

/** Adds one quote with its sections and returns its row. `year` goes in its number. Run it inside a transaction. */
export async function insertQuote(db: PoolClient, q: Omit<Quote, "id" | "number">, year: number): Promise<Record<string, unknown>> {
  // Next number = the year's highest + 1. Counting rows would reuse a number once an older quote is deleted.
  const [row] = (await db.query(
    `INSERT INTO quotes (number, customer_id, client, date, valid_until, status, currency, install_charge)
     SELECT $1::text || lpad(n::text, GREATEST(3, length(n::text)), '0'), $2, $3, $4, $5, $6, $7, $8
       FROM (SELECT COALESCE(MAX(substring(number FROM '[0-9]+$')::int), 0) + 1 AS n FROM quotes WHERE starts_with(number, $1::text)) next
     RETURNING id, number, client_id, customer_id, client, date::text, valid_until::text, status, currency, install_charge`,
    [`IA-Q-${year}-`, q.customerId, q.client, q.date, q.validUntil, q.status, q.currency ?? "INR", q.installCharge ?? 0],
  )).rows;
  await replaceQuoteSections(db, row.id as number, q.sections);
  return row;
}

/** Runs `save` again when two people creating a quote at the same moment get the same number; the second takes the next. */
export async function retryOnSameNumber<T>(save: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await save();
    } catch (err) {
      if ((err as { constraint?: string }).constraint !== "quotes_number_key" || attempt === 5) throw err;
    }
  }
}

export function quoteCreatedEntry(q: Quote, actor: { id: number; fullName: string; role: Role }): LogActionInput {
  const itemCount = q.sections.reduce((n, s) => n + s.items.length, 0);
  const { grandTotal } = calcQuoteTotal(q);
  return {
    module: "Quote",
    action: "create",
    entityType: "quote",
    entityId: q.id,
    entityName: q.number,
    summary: `Created quote ${q.number} for ${q.client} — ${q.sections.length} sections, ${itemCount} items, total ${formatCurrency(grandTotal, q.currency)}`,
    changes: { after: { number: q.number, client: q.client, date: q.date, validUntil: q.validUntil, status: q.status, sectionCount: q.sections.length, itemCount, grandTotal } },
    actor,
  };
}
