import { addDays, displayDate, parseISODate, toISODate, today } from "@/components/ui/calendar";
import { isISODate } from "@/lib/utils/isoDate";
import { can } from "@/lib/utils/permissions";
import type { Role, Task, TaskInput, TaskPriority, TaskStatus } from "@/types";

// The rules for CRM tasks, used by the page and the API alike.

type Person = { id: number; role: Role };

export const TASK_PRIORITIES: TaskPriority[] = ["Low", "Medium", "High", "Urgent"];
export const TASK_STATUS_COLOR: Record<TaskStatus, string> = { "To do": "#F59E0B", "Waiting for check": "#8B5CF6", Done: "#10B981", Cancelled: "#94A3B8" };
export const TASK_PRIORITY_COLOR: Record<TaskPriority, string> = { Low: "#94A3B8", Medium: "#3B82F6", High: "#F59E0B", Urgent: "#EF4444" };

export const isOpenTask = (t: Task) => t.status === "To do" || t.status === "Waiting for check";

/** Given to yourself: there is nobody else to check it. */
export const isOwnTask = (t: Task) => t.givenById !== null && t.givenById === t.assignedToId;

export const canSeeTask = (t: Task, me: Person) => t.givenById === me.id || t.assignedToId === me.id || can(me.role, "manageAllTasks");

/**
 * Edit, reassign, finalise, send back, cancel and reopen: the person who gave the task. An admin can step in, but not
 * on their own work while the giver is still here to check it.
 */
export const canManageTask = (t: Task, me: Person) =>
  t.givenById === me.id || (can(me.role, "manageAllTasks") && (t.assignedToId !== me.id || !t.givenByActive));

/** Work waiting for this person's check: what they gave, plus (for admins) what someone who has left gave. */
export const needsCheckBy = (t: Task, me: Person) =>
  t.status === "Waiting for check" && (t.givenById === me.id || !t.givenByActive) && canManageTask(t, me);

/** What's wrong with the form, or null. */
export function taskProblem(t: TaskInput): string | null {
  if (!t.title.trim()) return "Title is required";
  if (!t.assignedToId) return "Pick who should do this";
  if (!TASK_PRIORITIES.includes(t.priority)) return "Pick a priority";
  if (t.dueDate !== null && !isISODate(t.dueDate)) return "Pick a valid due date";
  return null;
}

/** Past its due date and still to do. Work already handed in for checking isn't late. */
export const isOverdueTask = (t: Task) => t.status === "To do" && !!t.dueDate && t.dueDate < toISODate(today());

/** The due date as the list shows it: red when late, orange today and tomorrow. */
export function taskDue(t: Task): { label: string; tone: "danger" | "warn" | "muted" } | null {
  if (!t.dueDate) return null;
  if (t.status !== "To do") return { label: displayDate(t.dueDate), tone: "muted" };
  const now = today();
  if (isOverdueTask(t)) {
    const days = Math.round((now.getTime() - (parseISODate(t.dueDate) ?? now).getTime()) / 86_400_000);
    return { label: `${days}d overdue`, tone: "danger" };
  }
  if (t.dueDate === toISODate(now)) return { label: "Due today", tone: "warn" };
  if (t.dueDate === toISODate(addDays(now, 1))) return { label: "Due tomorrow", tone: "warn" };
  return { label: displayDate(t.dueDate), tone: "muted" };
}
