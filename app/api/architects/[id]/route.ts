import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logAction, diffFields } from "@/lib/api/audit";
import { toArchitect, cleanArchitect } from "@/lib/architectsDb";
import type { ArchitectInput } from "@/types";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  const id = Number(params.id);
  const existing = await sql`SELECT * FROM architects WHERE id = ${id}`;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const before = toArchitect(existing[0]);
  const a = cleanArchitect((await req.json()) as Partial<ArchitectInput>);
  if (!a.name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  const dup = await sql`SELECT 1 FROM architects WHERE lower(name) = lower(${a.name}) AND id <> ${id}`;
  if (dup.length) return NextResponse.json({ error: `${a.name} is already in the list` }, { status: 409 });

  const rows = await sql`
    UPDATE architects SET name = ${a.name}, firm = ${a.firm}, phone = ${a.phone}, email = ${a.email}, city = ${a.city}, state = ${a.state}, notes = ${a.notes}
    WHERE id = ${id} RETURNING *`;
  // Customers and CRM records store the architect by name, so a rename follows through to them.
  if (before.name !== a.name) {
    await sql`UPDATE customers SET architect = ${a.name} WHERE lower(btrim(architect)) = lower(${before.name})`;
    await sql`UPDATE projects SET architect = ${a.name} WHERE lower(btrim(architect)) = lower(${before.name})`;
  }
  const updated = toArchitect(rows[0]);
  if (me) {
    const { id: _i, createdAt: _c, ...b } = before;
    await logAction({
      module: "CRM", action: "update", entityType: "architect", entityId: id, entityName: updated.name,
      summary: before.name !== a.name ? `Renamed architect ${before.name} to ${a.name}` : `Updated architect ${updated.name}`,
      changes: diffFields(b, { ...a }), actor: me,
    });
  }
  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  const id = Number(params.id);
  const existing = await sql`SELECT * FROM architects WHERE id = ${id}`;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const a = toArchitect(existing[0]);
  // Linked customers / CRM records keep the name as plain text.
  await sql`DELETE FROM architects WHERE id = ${id}`;
  if (me) {
    await logAction({
      module: "CRM", action: "delete", entityType: "architect", entityId: id, entityName: a.name,
      summary: `Deleted architect ${a.name}`, changes: { before: { name: a.name, firm: a.firm, phone: a.phone, email: a.email } }, actor: me,
    });
  }
  return NextResponse.json({ ok: true });
}
