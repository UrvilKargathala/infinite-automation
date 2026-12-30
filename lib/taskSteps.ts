import type { PoolClient } from "@neondatabase/serverless";
import { HttpError } from "@/lib/db";
import { addTaskEvent } from "@/lib/tasksDb";
import { changedByOthers, changedByOthersMessage, OLD_PAGE_MESSAGE, sameValue } from "@/lib/utils/changes";
import { canManageTask, isOpenTask, isOwnTask, taskProblem } from "@/lib/utils/tasks";
import { displayDate } from "@/components/ui/calendar";
import type { AuditAction, AuditChanges, Role, Task, TaskEvent, TaskInput, TaskStep } from "@/types";

type Actor = { id: number; fullName: string; role: Role };

/** What a step does: the columns it sets, its history lines, who is told, and its audit entry. */
export interface StepResult {
  set: Record<string, unknown>;
  events: { kind: TaskEvent["kind"]; note: string }[];
  /** "checker" = the giver, or the admins when the giver has left. The person taking the step is never told. */
  tell: { to: number | null | "checker"; text: string; color: string; link?: boolean }[];
  audit: { action: AuditAction; summary: string; changes: AuditChanges };
}

const NOW = Symbol("now()");

/** Checks one step against the rules and works out what it changes. Throws HttpError when it isn't allowed. */
export function takeStep(t: Task, me: Actor, step: TaskStep): StepResult {
  const name = `${t.number} (${t.title})`;
  const note = "note" in step && typeof step.note === "string" ? step.note.trim() : "";
  const wrongStatus = () => new HttpError(409, `This task is already "${t.status}". Refresh to see the latest.`);
  const move = (status: Task["status"], summary: string, reason = ""): StepResult["audit"] => ({
    action: "status_change", summary, changes: { before: { status: t.status }, after: { status, ...(reason && { note: reason }) } },
  });
  // Someone who has left can't redo the work, so it comes back with nobody on it.
  const back = { status: "To do", submitted_at: null, finished_at: null, cancel_reason: "", ...(!t.assignedToActive && { assigned_to: null }) };

  if (step.action === "submit") {
    if (t.assignedToId !== me.id) throw new HttpError(403, "Only the person doing this task can mark it as done");
    if (t.status !== "To do") throw wrongStatus();
    if (!note) throw new HttpError(400, "Add a note on what was done");
    const set = { done_note: note, send_back_reason: "", submitted_at: NOW };
    if (isOwnTask(t)) {
      return { set: { ...set, status: "Done", finished_at: NOW }, events: [{ kind: "finalised", note }], tell: [], audit: move("Done", `Finished own task ${name}`, note) };
    }
    return {
      set: { ...set, status: "Waiting for check" },
      events: [{ kind: "submitted", note }],
      tell: [{ to: "checker", text: `${me.fullName} finished ${name}. Please check it`, color: "#8B5CF6" }],
      audit: move("Waiting for check", `Marked task ${name} as done`, note),
    };
  }

  if (!canManageTask(t, me)) {
    throw new HttpError(403, t.assignedToId === me.id ? `Only ${t.givenByName ?? "the person who gave this task"} or another admin can do this` : "Only the person who gave this task can do this");
  }
  // When an admin steps in, the giver hears about it as well.
  const both = (text: string, color: string): StepResult["tell"] => [{ to: t.assignedToId, text, color }, ...(isOwnTask(t) ? [] : [{ to: t.givenById, text, color }])];

  if (step.action === "finalise") {
    if (t.status !== "Waiting for check") throw wrongStatus();
    return {
      set: { status: "Done", finished_at: NOW },
      events: [{ kind: "finalised", note: "" }],
      tell: both(`${me.fullName} checked and finalised ${name}`, "#10B981"),
      audit: move("Done", `Finalised task ${name}`),
    };
  }

  if (!note) throw new HttpError(400, "Add a reason");
  if (step.action === "sendBack") {
    if (t.status !== "Waiting for check") throw wrongStatus();
    return {
      set: { ...back, send_back_reason: note },
      events: [{ kind: "sent_back", note }],
      tell: both(`${me.fullName} sent back ${name}: ${note}`, "#EF4444"),
      audit: move("To do", `Sent back task ${name}`, note),
    };
  }
  if (step.action === "cancel") {
    if (!isOpenTask(t)) throw wrongStatus();
    return {
      set: { status: "Cancelled", cancel_reason: note, finished_at: NOW },
      events: [{ kind: "cancelled", note }],
      tell: both(`${me.fullName} cancelled ${name}: ${note}`, "#94A3B8"),
      audit: move("Cancelled", `Cancelled task ${name}`, note),
    };
  }
  if (step.action === "reopen") {
    if (isOpenTask(t)) throw wrongStatus();
    return {
      // Finished work that is reopened was not right yet, which is the same as being sent back.
      set: { ...back, send_back_reason: t.status === "Done" ? note : "" },
      events: [{ kind: "reopened", note }],
      tell: both(`${me.fullName} reopened ${name}: ${note}`, "#EF4444"),
      audit: move("To do", `Reopened task ${name}`, note),
    };
  }
  throw new HttpError(400, "Unknown action");
}

const FIELDS: Record<keyof TaskInput, { column: string; label: string }> = {
  title: { column: "title", label: "title" },
  details: { column: "details", label: "details" },
  priority: { column: "priority", label: "priority" },
  dueDate: { column: "due_date", label: "due date" },
  projectId: { column: "project_id", label: "CRM record" },
  assignedToId: { column: "assigned_to", label: "person" },
};

/** The form's fields and nothing else, tidied. */
export function readTaskInput(body: Partial<TaskInput>, from: TaskInput): TaskInput {
  const text = (v: unknown, old: string) => (typeof v === "string" ? v.trim() : old);
  const id = (v: unknown, old: number | null) => (v === undefined ? old : Number.isInteger(v) && (v as number) > 0 ? (v as number) : null);
  return {
    title: text(body.title, from.title),
    details: text(body.details, from.details),
    priority: body.priority ?? from.priority,
    dueDate: body.dueDate === undefined ? from.dueDate : body.dueDate || null,
    projectId: id(body.projectId, from.projectId),
    assignedToId: id(body.assignedToId, from.assignedToId),
  };
}

/** Checks the form, and that the person is active and the CRM record exists. Returns the person's name. */
export async function checkTaskInput(db: PoolClient, input: TaskInput, before?: Task): Promise<string> {
  const problem = taskProblem(input);
  if (problem) throw new HttpError(400, problem);
  let name = before?.assignedToName ?? "";
  if (input.assignedToId !== before?.assignedToId) {
    const { rows } = await db.query(`SELECT full_name FROM users WHERE id = $1 AND status = 'Active'`, [input.assignedToId]);
    if (!rows.length) throw new HttpError(400, "Pick an active user");
    name = rows[0].full_name;
  }
  if (input.projectId && input.projectId !== before?.projectId) {
    const { rows } = await db.query(`SELECT 1 FROM projects WHERE id = $1`, [input.projectId]);
    if (!rows.length) throw new HttpError(400, "That CRM record no longer exists");
  }
  return name;
}

/** Edit or reassign an open task. Returns null when nothing changed. */
export async function editTask(db: PoolClient, t: Task, me: Actor, body: Partial<TaskInput>, base?: Partial<TaskInput>): Promise<StepResult | null> {
  if (!canManageTask(t, me)) throw new HttpError(403, "Only the person who gave this task can change it");
  if (!base) throw new HttpError(409, OLD_PAGE_MESSAGE);
  if (!isOpenTask(t)) throw new HttpError(409, `This task is ${t.status.toLowerCase()}. Reopen it first.`);
  const next = readTaskInput(body, t);
  if (changedByOthers(base, t, next)) throw new HttpError(409, changedByOthersMessage("task"), true);
  const person = await checkTaskInput(db, next, t);
  const changed = (Object.keys(FIELDS) as (keyof TaskInput)[]).filter((k) => !sameValue(t[k], next[k]));
  if (changed.length === 0) return null;

  const reassigned = changed.includes("assignedToId");
  const edited = changed.filter((k) => k !== "assignedToId").map((k) => FIELDS[k].label);
  const name = `${t.number} (${next.title})`;
  const set: StepResult["set"] = Object.fromEntries(changed.map((k) => [FIELDS[k].column, next[k]]));
  const events: StepResult["events"] = [];
  const tell: StepResult["tell"] = [];
  if (reassigned) {
    // The new person starts afresh, even if the last one had already handed it in.
    Object.assign(set, { status: "To do", submitted_at: null, done_note: "", send_back_reason: "" });
    events.push({ kind: "assigned", note: `From ${t.assignedToName ?? "nobody"} to ${person}` });
    tell.push({ to: next.assignedToId, text: givenText(name, me.fullName, next.dueDate), color: "#F59E0B" });
    // They can't open it any more, so this one only links to the page.
    if (t.assignedToId !== t.givenById) tell.push({ to: t.assignedToId, text: `${name} was given to ${person} instead`, color: "#94A3B8", link: false });
  }
  if (edited.length) {
    events.push({ kind: "edited", note: `Changed ${edited.join(", ")}` });
    if (!reassigned) tell.push({ to: t.assignedToId, text: `${me.fullName} changed the ${edited.join(", ")} of ${name}`, color: "#1C5FCC" });
  }
  const values = (v: TaskInput, who: string | null) => Object.fromEntries(changed.map((k) => (k === "assignedToId" ? ["assignedTo", who] : [k, v[k]])));
  return {
    set, events, tell,
    audit: {
      action: "update",
      summary: `Updated task ${name}${reassigned ? `, reassigned to ${person}` : ""}`,
      changes: { before: values(t, t.assignedToName), after: values(next, person) },
    },
  };
}

export const givenText = (name: string, giver: string, dueDate: string | null) => `${giver} gave you ${name}${dueDate ? `, due ${displayDate(dueDate)}` : ""}`;

/** Writes a step: the task's columns and its history lines. */
export async function saveStep(db: PoolClient, t: Task, me: Actor, step: StepResult): Promise<void> {
  // Column names come from this file only, never from the request.
  const params: unknown[] = [t.id];
  const sets = Object.entries(step.set).map(([column, v]) => (v === NOW ? `${column} = now()` : `${column} = $${params.push(v)}`));
  await db.query(`UPDATE tasks SET ${sets.join(", ")} WHERE id = $1`, params);
  for (const e of step.events) await addTaskEvent(db, t.id, e.kind, me.fullName, e.note);
}
