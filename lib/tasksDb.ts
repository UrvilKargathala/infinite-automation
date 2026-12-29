import type { PoolClient } from "@neondatabase/serverless";
import { sql } from "@/lib/db";
import type { Task, TaskEvent } from "@/types";

const SELECT = `
  SELECT t.*, t.due_date::text AS due_date, p.customer_name AS project_name,
         a.full_name AS assigned_to_name, a.status = 'Active' AS assigned_to_active,
         g.full_name AS given_by_name, g.status = 'Active' AS given_by_active
  FROM tasks t
  LEFT JOIN users a ON a.id = t.assigned_to
  LEFT JOIN users g ON g.id = t.created_by
  LEFT JOIN projects p ON p.id = t.project_id`;

/** ISO, because Safari can't read the database's own "2026-12-29 10:00:00+00". */
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

function toTask(r: Record<string, unknown>): Task {
  return {
    id: r.id as number,
    number: (r.number as string) ?? "",
    title: r.title as string,
    details: r.details as string,
    priority: r.priority as Task["priority"],
    dueDate: (r.due_date as string) ?? null,
    projectId: (r.project_id as number) ?? null,
    projectName: (r.project_name as string) ?? null,
    assignedToId: (r.assigned_to as number) ?? null,
    assignedToName: (r.assigned_to_name as string) ?? null,
    assignedToActive: r.assigned_to_active === true,
    givenById: (r.created_by as number) ?? null,
    givenByName: (r.given_by_name as string) ?? null,
    givenByActive: r.given_by_active === true,
    status: r.status as Task["status"],
    doneNote: r.done_note as string,
    sendBackReason: r.send_back_reason as string,
    cancelReason: r.cancel_reason as string,
    createdAt: iso(r.created_at) ?? "",
    submittedAt: iso(r.submitted_at),
    finishedAt: iso(r.finished_at),
  };
}

/** Open tasks first, soonest due date first, then the newest. `all` for admins, else only what this user gave or was given. */
export async function listTasks(userId: number, all: boolean): Promise<Task[]> {
  const rows = await sql.query(
    `${SELECT} WHERE $1::boolean OR t.created_by = $2 OR t.assigned_to = $2
     ORDER BY t.status IN ('Done', 'Cancelled'), CASE WHEN t.status IN ('Done', 'Cancelled') THEN NULL ELSE t.due_date END NULLS LAST, t.id DESC`,
    [all, userId],
  );
  return rows.map(toTask);
}

export async function getTask(id: number): Promise<Task | null> {
  const rows = await sql.query(`${SELECT} WHERE t.id = $1`, [id]);
  return rows.length ? toTask(rows[0]) : null;
}

/** The task with its row locked until the transaction ends, so two people can't take the same step. */
export async function lockTask(db: PoolClient, id: number): Promise<Task | null> {
  const { rows } = await db.query(`${SELECT} WHERE t.id = $1 FOR UPDATE OF t`, [id]);
  return rows.length ? toTask(rows[0]) : null;
}

export async function addTaskEvent(db: PoolClient, taskId: number, kind: TaskEvent["kind"], userName: string, note = ""): Promise<void> {
  await db.query(`INSERT INTO task_events (task_id, kind, note, user_name) VALUES ($1, $2, $3, $4)`, [taskId, kind, note, userName]);
}

export async function listTaskEvents(taskId: number): Promise<TaskEvent[]> {
  const rows = await sql`SELECT id, kind, note, user_name, created_at FROM task_events WHERE task_id = ${taskId} ORDER BY created_at, id`;
  return rows.map((r) => ({ id: r.id as number, kind: r.kind as TaskEvent["kind"], note: r.note as string, userName: r.user_name as string, createdAt: iso(r.created_at) ?? "" }));
}

/** Link a notification opens: the Tasks tab with this task's panel open. */
export const taskHref = (id: number) => `/tasks?open=${id}`;
