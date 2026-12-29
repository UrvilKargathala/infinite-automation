import { NextResponse } from "next/server";
import { HttpError, withTransaction } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { can } from "@/lib/utils/permissions";
import { logAction } from "@/lib/api/audit";
import { createNotifications } from "@/lib/api/notifications";
import { addTaskEvent, getTask, listTasks, taskHref } from "@/lib/tasksDb";
import { checkTaskInput, givenText, readTaskInput } from "@/lib/taskSteps";
import type { TaskInput } from "@/types";

export const dynamic = "force-dynamic";

/** Admins see every task; everyone else sees what they gave and what they were given. */
export async function GET() {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await listTasks(me.id, can(me.role, "manageAllTasks")));
}

/** Give a task to someone (or to yourself). Every role can. */
export async function POST(req: Request) {
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = (await req.json()) as Partial<TaskInput>;
  const input = readTaskInput(body, { title: "", details: "", priority: "Medium", dueDate: null, projectId: null, assignedToId: null });

  let id: number;
  let person: string;
  try {
    ({ id, person } = await withTransaction(async (db) => {
      const name = await checkTaskInput(db, input);
      const { rows } = await db.query(
        `INSERT INTO tasks (title, details, priority, due_date, project_id, assigned_to, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [input.title, input.details, input.priority, input.dueDate, input.projectId, input.assignedToId, me.id],
      );
      const newId = rows[0].id as number;
      await db.query(`UPDATE tasks SET number = $2 WHERE id = $1`, [newId, `TSK-${String(newId).padStart(4, "0")}`]);
      await addTaskEvent(db, newId, "created", me.fullName, `Given to ${name}`);
      return { id: newId, person: name };
    }));
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }

  const task = (await getTask(id))!;
  if (task.assignedToId && task.assignedToId !== me.id) {
    await createNotifications([task.assignedToId], givenText(`${task.number} (${task.title})`, me.fullName, task.dueDate), "#F59E0B", taskHref(id));
  }
  await logAction({
    module: "CRM", action: "create", entityType: "task", entityId: id, entityName: task.number,
    summary: `Gave task ${task.number} (${task.title}) to ${person}`,
    changes: { after: { title: task.title, details: task.details, assignedTo: person, dueDate: task.dueDate, priority: task.priority, crmRecord: task.projectName, status: task.status } },
    actor: me,
  });
  return NextResponse.json(task, { status: 201 });
}
