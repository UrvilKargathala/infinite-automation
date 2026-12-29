import { NextResponse } from "next/server";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { getTask, listTaskEvents } from "@/lib/tasksDb";
import { canSeeTask } from "@/lib/utils/tasks";

export const dynamic = "force-dynamic";

/** A task's history, oldest first, for whoever can see the task. */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const me = await getCurrentAppUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = Number(params.id);
  const task = Number.isInteger(id) ? await getTask(id) : null;
  if (!task) return NextResponse.json({ error: "This task no longer exists" }, { status: 404 });
  if (!canSeeTask(task, me)) return NextResponse.json({ error: "This task isn't yours" }, { status: 403 });
  return NextResponse.json(await listTaskEvents(id));
}
