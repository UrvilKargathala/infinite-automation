import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";

/** Mark this CRM record's chat as read up to now for the signed-in user (clears its unread badge). */
export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  await sql`
    INSERT INTO project_message_reads (user_id, project_id, last_read_at) VALUES (${me.id}, ${Number(params.id)}, now())
    ON CONFLICT (user_id, project_id) DO UPDATE SET last_read_at = now()
  `;
  return NextResponse.json({ ok: true });
}
