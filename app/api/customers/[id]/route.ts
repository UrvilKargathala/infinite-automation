import { NextResponse } from "next/server";
import { sql, withTransaction, HttpError } from "@/lib/db";
import { ensureArchitect } from "@/lib/architectsDb";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logAction, diffFields } from "@/lib/api/audit";
import { toCustomer } from "@/lib/customersDb";
import { contactErrors, customerFullName } from "@/lib/utils/customer";
import { changedByOthers, changedByOthersMessage, OLD_PAGE_MESSAGE } from "@/lib/utils/changes";
import type { Customer, CustomerInput } from "@/types";

const pickAudited = (c: Customer) => ({
  name: c.name, prefix: c.prefix, segment: c.segment, email: c.email, phone: c.phone, architect: c.architect, gstNo: c.gstNo,
  address: c.address, city: c.city, state: c.state, postcode: c.postcode, birthday: c.birthday, notes: c.notes,
});

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = Number(params.id);
  const rows = await sql`SELECT * FROM customers WHERE id = ${id}`;
  if (rows.length === 0) return NextResponse.json({ error: "This customer no longer exists" }, { status: 404 });

  const [tickets, projects, quotes] = await Promise.all([
    sql`SELECT id, subject, status, priority FROM tickets WHERE customer_id = ${id} ORDER BY id DESC`,
    sql`SELECT id, site_address, stage FROM projects WHERE customer_id = ${id} ORDER BY id DESC`,
    sql`SELECT id, number, status, currency FROM quotes WHERE customer_id = ${id} ORDER BY id DESC`,
  ]);

  return NextResponse.json({
    ...toCustomer(rows[0]),
    tickets: tickets.map((t) => ({ id: t.id, subject: t.subject, status: t.status, priority: t.priority })),
    projects: projects.map((p) => ({ id: p.id, siteAddress: p.site_address, stage: p.stage })),
    quotes: quotes.map((q) => ({ id: q.id, number: q.number, status: q.status, currency: q.currency })),
  });
}

/** Saves the fields sent, and only if they still have the values the user started from (`base`). */
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = Number(params.id);
  const { base, ...body } = (await req.json()) as Partial<CustomerInput> & { base?: Partial<Customer> };
  const me = await getCurrentAppUser();
  if (!base) return NextResponse.json({ error: OLD_PAGE_MESSAGE }, { status: 409 });

  let saved;
  try {
    saved = await withTransaction(async (db) => {
      const [locked] = (await db.query(`SELECT * FROM customers WHERE id = $1 FOR NO KEY UPDATE`, [id])).rows;
      if (!locked) throw new HttpError(404, "This customer no longer exists");
      const current = toCustomer(locked);
      if (changedByOthers(base, current, body)) throw new HttpError(409, changedByOthersMessage("customer"), true);
      const merged = { ...current, ...body };
      // The display name follows first name + surname; a bare `name` patch (older callers) sets the first name.
      if (body.firstName === undefined && body.surname === undefined && body.name !== undefined) {
        merged.firstName = body.name;
        merged.surname = "";
      }
      merged.name = customerFullName(merged.firstName, merged.surname);
      if (!merged.name) throw new HttpError(400, "Name is required");
      const bad = contactErrors(merged, current);
      if (bad.phone || bad.email) throw new HttpError(400, (bad.phone ?? bad.email) as string);

      const [row] = (await db.query(
        `UPDATE customers SET name = $2, prefix = $3, first_name = $4, surname = $5, segment = $6, contact_name = $7, email = $8, phone = $9,
           architect = $10, gst_no = $11, address = $12, city = $13, state = $14, postcode = $15, birthday = $16, notes = $17
         WHERE id = $1 RETURNING *`,
        [id, merged.name, merged.prefix, merged.firstName.trim(), merged.surname.trim(), merged.segment, merged.contactName, merged.email, merged.phone,
          merged.architect, merged.gstNo, merged.address, merged.city, merged.state, merged.postcode, merged.birthday, merged.notes],
      )).rows;
      // CRM records keep a copy of the customer's name for their card, so it follows the customer.
      await db.query(`UPDATE projects SET customer_name = $2 WHERE customer_id = $1 AND customer_name <> $2`, [id, merged.name]);
      return { current, updated: toCustomer(row) };
    });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message, conflict: err.conflict }, { status: err.status });
    throw err;
  }
  const { current, updated } = saved;
  const after: Promise<void>[] = [];
  // Only a newly chosen architect joins the directory. Otherwise any save would bring back one that was renamed or deleted.
  if (updated.architect !== current.architect) after.push(ensureArchitect(updated.architect, `customer ${updated.name}`));

  if (me) {
    const changes = diffFields(
      pickAudited(current),
      pickAudited(updated)
    );
    if (changes) {
      after.push(logAction({
        module: "CRM",
        action: "update",
        entityType: "customer",
        entityId: updated.id,
        entityName: updated.name,
        summary: `Updated customer ${updated.name}`,
        changes,
        actor: me,
      }));
    }
  }
  await Promise.all(after);

  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = Number(params.id);
  const existing = await sql`SELECT * FROM customers WHERE id = ${id}`;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const toDelete = toCustomer(existing[0]);

  await sql`DELETE FROM customers WHERE id = ${id}`;

  {
    await logAction({
      module: "CRM",
      action: "delete",
      entityType: "customer",
      entityId: toDelete.id,
      entityName: toDelete.name,
      summary: `Deleted customer ${toDelete.name}`,
      changes: { before: { name: toDelete.name, segment: toDelete.segment } },
      actor: me,
    });
  }

  return NextResponse.json({ ok: true });
}
