import { NextResponse } from "next/server";
import { HttpError, sql, withTransaction } from "@/lib/db";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { logAction } from "@/lib/api/audit";
import { createNotifications } from "@/lib/api/notifications";
import { getTask, lockTask, taskHref } from "@/lib/tasksDb";
import { editTask, saveStep, takeStep } from "@/lib/taskSteps";
import { canSeeTask } from "@/lib/utils/tasks";
import type { TaskInput, TaskStep } from "@/types";

type Body = TaskStep | ({ action: "edit"; base?: Partial<TaskInput> } & Partial<TaskInput>);

/** One step on a task: edit, submit, finalise, sendBack, cancel or reopen. The rules are in lib/taskSteps.ts. */
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const body = (await req.json()) as Body;

  let done;
  try {
    done = await withTransaction(async (db) => {
      const task = await lockTask(db, id);
      if (!task) throw new HttpError(404, "This task no longer exists");
      if (!canSeeTask(task, me)) throw new HttpError(403, "This task isn't yours");
      const step = body.action === "edit" ? await editTask(db, task, me, body, body.base) : takeStep(task, me, body);
      if (step) await saveStep(db, task, me, step);
      return { task, step };
    });
  } catch (err) {
    if (err instanceof HttpError) return NextResponse.json({ error: err.message, conflict: err.conflict }, { status: err.status });
    throw err;
  }

  const { task, step } = done;
  if (step) {
    for (const { to, text, color, link = true } of step.tell) {
      const ids = to !== "checker" ? [to] : task.givenByActive ? [task.givenById]
        : (await sql`SELECT id FROM users WHERE status = 'Active' AND role IN ('Super Admin', 'Admin')`).map((r) => r.id as number);
      await createNotifications(ids.filter((u): u is number => u !== null && u !== me.id), text, color, link ? taskHref(id) : "/tasks");
    }
    await logAction({ module: "CRM", entityType: "task", entityId: id, entityName: task.number, actor: me, ...step.audit });
  }
  return NextResponse.json(await getTask(id));
}
