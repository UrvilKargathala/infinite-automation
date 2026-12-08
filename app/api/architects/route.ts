import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logAction } from "@/lib/api/audit";
import { toArchitect, cleanArchitect } from "@/lib/architectsDb";
import type { ArchitectInput } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await sql`SELECT * FROM architects ORDER BY lower(name)`;
  return NextResponse.json(rows.map(toArchitect));
}

export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  const a = cleanArchitect((await req.json()) as Partial<ArchitectInput>);
  if (!a.name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  const dup = await sql`SELECT 1 FROM architects WHERE lower(name) = lower(${a.name})`;
  if (dup.length) return NextResponse.json({ error: `${a.name} is already in the list` }, { status: 409 });

  const rows = await sql`
    INSERT INTO architects (name, firm, phone, email, city, state, notes)
    VALUES (${a.name}, ${a.firm}, ${a.phone}, ${a.email}, ${a.city}, ${a.state}, ${a.notes})
    RETURNING *`;
  const created = toArchitect(rows[0]);
  if (me) {
    await logAction({
      module: "CRM", action: "create", entityType: "architect", entityId: created.id, entityName: created.name,
      summary: `Added architect ${created.name}${created.firm ? ` (${created.firm})` : ""}`,
      changes: { after: { ...a } }, actor: me,
    });
  }
  return NextResponse.json(created, { status: 201 });
}
