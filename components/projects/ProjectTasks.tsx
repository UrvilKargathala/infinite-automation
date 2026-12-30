"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { TaskModal } from "@/components/tasks/TaskModal";
import { useTasks } from "@/lib/hooks/useTasks";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { AGE_TONE_CLASS } from "@/lib/utils/complaints";
import { can } from "@/lib/utils/permissions";
import { TASK_STATUS_COLOR, taskDue } from "@/lib/utils/tasks";

/** The tasks linked to a CRM record, in its Details. `adding` lives in the panel, so Escape closes only the form. */
export function ProjectTasks({ projectId, adding, setAdding }: { projectId: number; adding: boolean; setAdding: (v: boolean) => void }) {
  const me = useAuthStore((s) => s.user);
  const { tasks, isLoading, isError } = useTasks();
  const linked = tasks.filter((t) => t.projectId === projectId && t.status !== "Cancelled");
  const seesAll = !!me && can(me.role, "manageAllTasks");

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div className="text-xs text-text-muted">Tasks</div>
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1 text-xs text-brand-blue hover:underline"><Plus size={13} /> Add task</button>
      </div>
      {linked.length === 0 ? (
        <div className="text-sm text-text-muted bg-surface-alt rounded-xl px-3 py-2.5">
          {isLoading ? "Loading…" : isError ? "Couldn't load the tasks." : seesAll ? "No tasks for this record yet" : "No tasks here that you gave or were given"}
        </div>
      ) : (
        <div className="space-y-1.5">
          {linked.map((t) => {
            const due = taskDue(t);
            return (
              <Link key={t.id} href={`/tasks?open=${t.id}`} className="flex items-center justify-between gap-3 bg-surface-alt rounded-xl px-3 py-2.5 hover:bg-brand-tint transition-colors">
                <span className="min-w-0">
                  <span className="block text-sm text-text-primary truncate">{t.title}</span>
                  <span className="block text-xs text-text-muted truncate">
                    {t.assignedToName ?? "Nobody"}{due && t.status === "To do" && <span className={AGE_TONE_CLASS[due.tone]}> · {due.label}</span>}
                  </span>
                </span>
                <Badge color={TASK_STATUS_COLOR[t.status]} className="shrink-0">{t.status}</Badge>
              </Link>
            );
          })}
        </div>
      )}
      <TaskModal open={adding} projectId={projectId} onClose={() => setAdding(false)} />
    </div>
  );
}
