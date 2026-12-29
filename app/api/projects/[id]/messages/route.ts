import { auditChat } from "@/lib/api/chatAudit";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { notifyChatMessage } from "@/lib/api/chatNotify";
import type { Attachment, ProjectMessage } from "@/types";

export const dynamic = "force-dynamic";

function toMessage(r: Record<string, unknown>): ProjectMessage {
  return {
    id: r.id as number,
    projectId: r.project_id as number,
    userId: r.user_id as number,
    fullName: r.full_name as string,
    text: r.deleted ? "" : (r.text as string),
    attachments: r.deleted ? [] : ((r.attachments as Attachment[]) ?? []),
    createdAt: r.created_at as string,
    replyToId: (r.reply_to_id as number) ?? null,
    replyToText: r.reply_to_deleted ? null : ((r.reply_to_text as string) ?? null),
    replyToDeleted: !!r.reply_to_deleted,
    replyToFullName: (r.reply_to_full_name as string) ?? null,
    isForwarded: r.is_forwarded as boolean,
    deleted: r.deleted as boolean,
    edited: r.edited as boolean,
    starred: !!r.starred,
  };
}

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const projectId = Number(params.id);

  const messageRows = await sql`
    SELECT m.id, m.project_id, m.text, m.attachments, m.created_at::text AS created_at,
           m.reply_to_id, m.is_forwarded, m.deleted, m.edited, m.starred,
           u.id AS user_id, u.full_name,
           rt.text AS reply_to_text, rt.deleted AS reply_to_deleted, ru.full_name AS reply_to_full_name
    FROM project_messages m
    JOIN users u ON u.id = m.user_id
    LEFT JOIN project_messages rt ON rt.id = m.reply_to_id
    LEFT JOIN users ru ON ru.id = rt.user_id
    WHERE m.project_id = ${projectId}
    ORDER BY m.created_at ASC
  `;

  return NextResponse.json(messageRows.map(toMessage));
}

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const projectId = Number(params.id);
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = (await req.json()) as {
    text?: string;
    attachments?: Attachment[];
    replyToId?: number | null;
    isForwarded?: boolean;
  };
  const text = (body.text ?? "").trim();
  const attachments = body.attachments ?? [];
  const replyToId = body.replyToId ?? null;
  const isForwarded = body.isForwarded ?? false;
  if (!text && attachments.length === 0) {
    return NextResponse.json({ error: "Message text or attachment required" }, { status: 400 });
  }

  const rows = await sql`
    INSERT INTO project_messages (project_id, user_id, text, attachments, reply_to_id, is_forwarded)
    VALUES (${projectId}, ${me.id}, ${text}, ${JSON.stringify(attachments)}, ${replyToId}, ${isForwarded})
    RETURNING id, created_at::text AS created_at
  `;
  const messageId = rows[0].id as number;
  await auditChat({ kind: "project", recordId: projectId, messageId, action: "create", actor: me, text, attachments });

  // Let the assignee, earlier participants and anyone @mentioned know (notification links straight into this chat).
  const [record] = await sql.query(`SELECT customer_name AS label, assigned FROM projects WHERE id = $1`, [projectId]);
  if (record) {
    await notifyChatMessage({
      kind: "project", recordId: projectId, recordLabel: record.label as string, assignedName: (record.assigned as string) ?? "",
      sender: me, text, attachments: attachments.length,
    });
  }

  let replyToText: string | null = null;
  let replyToDeleted = false;
  let replyToFullName: string | null = null;
  if (replyToId) {
    const rt = await sql`
      SELECT m.text, m.deleted, u.full_name FROM project_messages m JOIN users u ON u.id = m.user_id WHERE m.id = ${replyToId}
    `;
    if (rt.length > 0) {
      replyToDeleted = rt[0].deleted as boolean;
      replyToText = replyToDeleted ? null : (rt[0].text as string);
      replyToFullName = rt[0].full_name as string;
    }
  }

  const message: ProjectMessage = {
    id: messageId,
    projectId,
    userId: me.id,
    fullName: me.fullName,
    text,
    attachments,
    createdAt: rows[0].created_at as string,
    replyToId,
    replyToText,
    replyToDeleted,
    replyToFullName,
    isForwarded,
    deleted: false,
    edited: false,
    starred: false,
  };

  return NextResponse.json(message, { status: 201 });
}
