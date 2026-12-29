"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, Pencil, X } from "lucide-react";
import { displayDate } from "@/components/ui/calendar";
import { confirmDiscard } from "@/components/ui/ConfirmDialog";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useTaskEvents } from "@/lib/hooks/useTasks";
import { canManageTask, isOpenTask, TASK_PRIORITY_COLOR, TASK_STATUS_COLOR, taskDue } from "@/lib/utils/tasks";
import { AGE_TONE_CLASS } from "@/lib/utils/complaints";
import { TaskActions, type ReasonStep } from "./TaskActions";
import type { Role, Task, TaskEvent } from "@/types";

const EVENT: Record<TaskEvent["kind"], { label: string; dot: string }> = {
  created: { label: "Given", dot: "bg-brand-blue" },
  assigned: { label: "Reassigned", dot: "bg-purple" },
  edited: { label: "Edited", dot: "bg-text-muted" },
  submitted: { label: "Marked as done", dot: "bg-purple" },
  finalised: { label: "Finalised", dot: "bg-success" },
  sent_back: { label: "Sent back", dot: "bg-danger" },
  cancelled: { label: "Cancelled", dot: "bg-text-muted" },
  reopened: { label: "Reopened", dot: "bg-danger" },
};

const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const iconBtn = "w-9 h-9 rounded-full flex items-center justify-center text-text-secondary hover:bg-surface-alt hover:text-text-primary transition-colors";

function Block({ title, tone = "bg-surface-alt", children }: { title: string; tone?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-text-muted mb-1">{title}</div>
      <div className={`text-sm text-text-primary whitespace-pre-wrap break-words rounded-xl px-3 py-2.5 ${tone}`}>{children}</div>
    </div>
  );
}

function PersonLine({ title, name, active }: { title: string; name: string | null; active: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-text-muted mb-1">{title}</div>
      {name ? (
        <div className="flex items-center gap-2 text-text-primary min-w-0"><Avatar name={name} size="xs" /><span className="truncate">{name}</span></div>
      ) : <div className="text-warning">Nobody</div>}
      {name && !active && <div className="text-xs text-warning mt-0.5">No longer active</div>}
    </div>
  );
}

type PanelProps = { onClose: () => void; onEdit: (t: Task) => void; /** The edit form is open on top. */ formOpen: boolean };

/** Task side panel: details, the next step for this person, and the full history. A new task or status starts with an empty note. */
export function TaskPanel({ task, ...props }: PanelProps & { task: Task | null }) {
  const me = useAuthStore((s) => s.user);
  return task && me ? <OpenTask key={`${task.id} ${task.status}`} task={task} me={me} {...props} /> : null;
}

function OpenTask({ task, me, onClose, onEdit, formOpen }: PanelProps & { task: Task; me: { id: number; role: Role } }) {
  const events = useTaskEvents(task.id);
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState<ReasonStep | null>(null);

  // A half-written note isn't thrown away by a stray click or Escape.
  const typed = Boolean(note.trim());
  const requestClose = useCallback(async () => {
    if (!typed || (await confirmDiscard())) onClose();
  }, [typed, onClose]);

  useEffect(() => {
    // While the edit form is open on top, Escape belongs to it.
    if (formOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") requestClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [formOpen, requestClose]);

  const due = taskDue(task);
  const canEdit = canManageTask(task, me) && isOpenTask(task);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm" onClick={requestClose}>
      <div role="dialog" aria-modal="true" aria-label={`Task ${task.number}`} className="bg-white w-full sm:w-[460px] h-full shadow-modal flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 pt-5 pb-4 border-b border-border shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-text-muted font-numeric tabular-nums">{task.number}</div>
              <h2 className="text-xl text-text-primary break-words">{task.title}</h2>
            </div>
            <div className="flex items-center shrink-0 -mr-1.5">
              {canEdit && <button onClick={() => onEdit(task)} aria-label="Edit" title="Edit or reassign" className={iconBtn}><Pencil size={16} /></button>}
              <button onClick={requestClose} aria-label="Close" className={iconBtn}><X size={18} /></button>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <Badge color={TASK_STATUS_COLOR[task.status]}>{task.status}</Badge>
            {task.sendBackReason && <Badge color="#EF4444">Sent back</Badge>}
            <Badge color={TASK_PRIORITY_COLOR[task.priority]}>{task.priority}</Badge>
            {due && due.tone !== "muted" && <span className={`text-xs ${AGE_TONE_CLASS[due.tone]}`}>{due.label}</span>}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {task.sendBackReason && <Block title="Why it came back" tone="bg-danger/5 border border-danger/20">{task.sendBackReason}</Block>}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <PersonLine title="Given to" name={task.assignedToName} active={task.assignedToActive} />
            <PersonLine title="Given by" name={task.givenByName} active={task.givenByActive} />
            <div>
              <div className="text-xs text-text-muted mb-1">Due date</div>
              <div className="text-text-primary">{displayDate(task.dueDate) || "No due date"}</div>
            </div>
            <div>
              <div className="text-xs text-text-muted mb-1">Given on</div>
              <div className="text-text-primary">{when(task.createdAt)}</div>
            </div>
          </div>
          {task.projectId && (
            <div>
              <div className="text-xs text-text-muted mb-1">CRM record</div>
              <Link href={`/crm?open=${task.projectId}`} className="inline-flex items-center gap-1.5 text-sm text-brand-blue hover:underline"><Briefcase size={15} /> {task.projectName}</Link>
            </div>
          )}
          {task.details && <Block title="Details">{task.details}</Block>}
          {(task.status === "Waiting for check" || task.status === "Done") && <Block title="What was done" tone="bg-success/5 border border-success/20">{task.doneNote}</Block>}
          {task.status === "Cancelled" && <Block title="Why it was cancelled">{task.cancelReason}</Block>}

          <TaskActions task={task} note={note} setNote={setNote} asking={asking} setAsking={setAsking} />

          <div>
            <div className="text-xs text-text-muted mb-2 uppercase tracking-wider">History</div>
            {events.isLoading && <div className="text-sm text-text-muted">Loading…</div>}
            {events.isError && <div className="text-sm text-danger">Couldn&apos;t load the history.</div>}
            <ol className="space-y-3">
              {(events.data ?? []).map((ev) => (
                <li key={ev.id} className="flex items-start gap-2.5">
                  <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${EVENT[ev.kind].dot}`} />
                  <div className="min-w-0">
                    <div className="text-sm text-text-primary">{EVENT[ev.kind].label} <span className="text-text-muted">by {ev.userName}</span></div>
                    {ev.note && <div className="text-xs text-text-secondary mt-0.5 whitespace-pre-wrap break-words">{ev.note}</div>}
                    <div className="text-xs text-text-muted">{when(ev.createdAt)}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
