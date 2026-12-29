import { hashPassword } from "@/lib/password";
import { isStrongPassword } from "@/lib/utils/passwordRules";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { can } from "@/lib/utils/permissions";
import { logAction, diffFields } from "@/lib/api/audit";
import { DEFAULT_CURRENCY, isCurrencyCode } from "@/lib/utils/currency";
import { PASSWORD_SET } from "@/lib/loginLimit";
import { DELETED_EMAIL_DOMAIN, isDeletedUser } from "@/lib/usersDb";
import type { User } from "@/types";

function toUser(row: Record<string, unknown>): User {
  return {
    id: row.id as number,
    fullName: row.full_name as string,
    email: row.email as string,
    role: row.role as User["role"],
    status: row.status as User["status"],
    ticketAlerts: row.ticket_alerts as boolean,
    quoteAlerts: row.quote_alerts as boolean,
    currency: isCurrencyCode(row.currency) ? row.currency : DEFAULT_CURRENCY,
  };
}

export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const id = Number(params.id);
  const { password: newPassword, ...body } = (await req.json()) as Partial<Omit<User, "id" | "hasPassword">> & { password?: string };
  if (newPassword !== undefined && !isStrongPassword(newPassword)) {
    return NextResponse.json({ error: "Set a password that meets every rule" }, { status: 400 });
  }
  const existing = await sql`SELECT * FROM users WHERE id = ${id}`;
  if (existing.length === 0 || isDeletedUser(existing[0].email)) return NextResponse.json({ error: "This user no longer exists" }, { status: 404 });
  const current = toUser(existing[0]);
  const isSelf = id === me.id;

  if (body.currency !== undefined && !isCurrencyCode(body.currency)) {
    return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
  }

  if (isSelf) {
    // Everyone may edit their own name/email, but never self-promote role/status
    body.role = current.role;
    body.status = current.status;
  } else {
    // Currency and alerts are personal settings — only their owner changes them
    body.currency = current.currency;
    body.ticketAlerts = current.ticketAlerts;
    body.quoteAlerts = current.quoteAlerts;
    if (!can(me.role, "editUser")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    // Admin may only edit/deactivate Purchase users, and can't grant Admin/Super Admin
    if (me.role === "Admin") {
      if (current.role !== "Purchase") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (body.role && body.role !== "Purchase") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const merged = { ...current, ...body };
  if (merged.email.trim().toLowerCase() !== current.email.trim().toLowerCase()) {
    const dupe = await sql`SELECT 1 FROM users WHERE lower(email) = ${merged.email.trim().toLowerCase()} AND id <> ${id}`;
    if (dupe.length) return NextResponse.json({ error: "Another user already has this email" }, { status: 409 });
  }
  const rows = await sql`
    UPDATE users SET full_name = ${merged.fullName}, email = ${merged.email},
      role = ${merged.role}, status = ${merged.status},
      ticket_alerts = ${merged.ticketAlerts}, quote_alerts = ${merged.quoteAlerts},
      currency = ${merged.currency}
    WHERE id = ${id}
    RETURNING *
  `;
  const updated = toUser(rows[0]);

  // A new password is hashed here and never stored or logged as text. Allowed for yourself, or by whoever may edit this user (checked above).
  if (newPassword) {
    await sql`UPDATE users SET password_hash = ${await hashPassword(newPassword)} WHERE id = ${id}`;
    await logAction({
      module: "User Management",
      action: "update",
      entityType: "user",
      entityId: updated.id,
      entityName: updated.fullName,
      summary: isSelf ? `${updated.fullName} changed their password` : `Set a new password for ${updated.fullName}`,
      metadata: PASSWORD_SET,
      actor: me,
    });
  }

  // "Assigned to" on CRM records and tickets stores the person's name (and chat notifications match on it),
  // so a rename carries over to everything they're assigned.
  if (updated.fullName !== current.fullName) {
    await sql`UPDATE projects SET assigned = ${updated.fullName} WHERE assigned = ${current.fullName}`;
    await sql`UPDATE tickets SET assigned = ${updated.fullName} WHERE assigned = ${current.fullName}`;
  }

  if (updated.role !== current.role) {
    await logAction({
      module: "User Management",
      action: "role_change",
      entityType: "user",
      entityId: updated.id,
      entityName: updated.fullName,
      summary: `Changed ${updated.fullName} role from ${current.role} to ${updated.role}`,
      changes: { before: { role: current.role }, after: { role: updated.role } },
      actor: me,
    });
  }

  if (updated.status !== current.status) {
    await logAction({
      module: "User Management",
      action: "status_change",
      entityType: "user",
      entityId: updated.id,
      entityName: updated.fullName,
      summary: updated.status === "Inactive" ? `Deactivated user ${updated.fullName}` : `Reactivated user ${updated.fullName}`,
      changes: { before: { status: current.status }, after: { status: updated.status } },
      actor: me,
    });
  }

  const otherChanges = diffFields(
    { fullName: current.fullName, email: current.email },
    { fullName: updated.fullName, email: updated.email }
  );
  if (otherChanges) {
    await logAction({
      module: "User Management",
      action: "update",
      entityType: "user",
      entityId: updated.id,
      entityName: updated.fullName,
      summary: `Updated user ${updated.fullName}`,
      changes: otherChanges,
      actor: me,
    });
  }

  return NextResponse.json(can(me.role, "viewUsers") ? { ...updated, hasPassword: Boolean(newPassword || existing[0].password_hash) } : updated);
}

/**
 * Removes a user's access for good but keeps what they wrote (see lib/usersDb.ts): their chat messages stay under
 * their name. Complaints and open tasks still with them become unassigned, so someone else can pick them up; whoever
 * gave the task is told.
 */
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(me.role, "deleteUser")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number(params.id);
  if (id === me.id) return NextResponse.json({ error: "You can't delete your own account. Ask another Super Admin to do it." }, { status: 409 });
  const existing = await sql`SELECT * FROM users WHERE id = ${id}`;
  if (existing.length === 0 || isDeletedUser(existing[0].email)) return NextResponse.json({ error: "This user no longer exists" }, { status: 404 });
  const deleted = toUser(existing[0]);

  await sql`
    WITH unread AS (DELETE FROM notifications WHERE user_id = ${id}),
         waiting AS (UPDATE complaints SET engineer_id = NULL WHERE engineer_id = ${id} AND status = 'Pending'),
         tasks_left AS (
           UPDATE tasks SET assigned_to = NULL WHERE assigned_to = ${id} AND status IN ('To do', 'Waiting for check')
           RETURNING id, number, title, created_by
         ),
         task_history AS (
           INSERT INTO task_events (task_id, kind, note, user_name)
           SELECT id, 'assigned', ${`${deleted.fullName} was deleted, so this needs someone new`}, ${me.fullName} FROM tasks_left
         ),
         tell_givers AS (
           INSERT INTO notifications (user_id, text, color, href)
           SELECT created_by, number || ' (' || title || ') needs someone new: ' || ${deleted.fullName}::text || ' was deleted', '#F59E0B', '/tasks?open=' || id
             FROM tasks_left WHERE created_by <> ${id}
         )
    UPDATE users SET status = 'Inactive', email = ${`deleted-user-${id}${DELETED_EMAIL_DOMAIN}`}, password_hash = NULL,
      ticket_alerts = false, quote_alerts = false
    WHERE id = ${id}
  `;
  await logAction({
    module: "User Management",
    action: "delete",
    entityType: "user",
    entityId: deleted.id,
    entityName: deleted.fullName,
    summary: `Deleted user ${deleted.fullName} (${deleted.email})`,
    changes: { before: { fullName: deleted.fullName, email: deleted.email, role: deleted.role, status: deleted.status } },
    actor: me,
  });
  return NextResponse.json({ ok: true });
}
