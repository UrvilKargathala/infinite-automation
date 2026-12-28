import { auditChat } from "@/lib/api/chatAudit";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";

export async function PATCH(req: Request, props: { params: Promise<{ id: string; messageId: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const messageId = Number(params.messageId);
  const { text } = (await req.json()) as { text?: string };
  const trimmed = (text ?? "").trim();

  const existing = await sql`SELECT user_id, deleted, attachments FROM ticket_messages WHERE id = ${messageId}`;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing[0].user_id !== me.id) {
    return NextResponse.json({ error: "You can only edit your own messages" }, { status: 403 });
  }
  if (existing[0].deleted) return NextResponse.json({ error: "Message was deleted" }, { status: 400 });
  const hasAttachments = ((existing[0].attachments as unknown[]) ?? []).length > 0;
  if (!trimmed && !hasAttachments) {
    return NextResponse.json({ error: "Message text is required" }, { status: 400 });
  }

  await sql`UPDATE ticket_messages SET text = ${trimmed}, edited = true WHERE id = ${messageId}`;
  await auditChat({ kind: "ticket", recordId: Number(params.id), messageId, action: "update", actor: me, text: trimmed });
  return NextResponse.json({ ok: true, text: trimmed });
}

export async function DELETE(_req: Request, props: { params: Promise<{ id: string; messageId: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const messageId = Number(params.messageId);
  const existing = await sql`SELECT user_id FROM ticket_messages WHERE id = ${messageId}`;
  if (existing.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing[0].user_id !== me.id) {
    return NextResponse.json({ error: "You can only delete your own messages" }, { status: 403 });
  }

  await sql`UPDATE ticket_messages SET deleted = true WHERE id = ${messageId}`;
  await auditChat({ kind: "ticket", recordId: Number(params.id), messageId, action: "delete", actor: me });
  return NextResponse.json({ ok: true });
}
