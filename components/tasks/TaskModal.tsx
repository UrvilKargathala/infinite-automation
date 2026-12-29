"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useUserStore } from "@/lib/store/useUserStore";
import { useTaskActions } from "@/lib/hooks/useTasks";
import { CANCELLED } from "@/lib/utils/pipeline";
import { TASK_PRIORITIES, taskProblem } from "@/lib/utils/tasks";
import type { Task, TaskInput, TaskPriority } from "@/types";

const EMPTY: TaskInput = { title: "", details: "", priority: "Medium", dueDate: null, projectId: null, assignedToId: null };

type FormProps = { onClose: () => void; task?: Task | null; projectId?: number | null };

/** Give a task, or edit / reassign one. `projectId` links a new task to the CRM record it was added from. */
export function TaskModal({ open, ...props }: FormProps & { open: boolean }) {
  // Mounted fresh each time it opens, so the list refreshing underneath never wipes what was typed.
  return open ? <TaskForm {...props} /> : null;
}

function TaskForm({ onClose, task, projectId = null }: FormProps) {
  const me = useAuthStore((s) => s.user);
  const users = useUserStore((s) => s.users);
  const fetchUsers = useUserStore((s) => s.fetchAll);
  const projects = useProjectStore((s) => s.projects);
  const { create, edit } = useTaskActions();
  // The task as it was when the form opened: only what differs from it is saved.
  const [opened] = useState<Task | null>(task ?? null);
  const [form, setForm] = useState<TaskInput>(() =>
    task ? { title: task.title, details: task.details, priority: task.priority, dueDate: task.dueDate, projectId: task.projectId, assignedToId: task.assignedToId } : { ...EMPTY, projectId });

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const people = useMemo(() => users.filter((u) => u.status === "Active").sort((a, b) => a.fullName.localeCompare(b.fullName)), [users]);
  // Someone since deactivated stays in the list, so opening the form doesn't look like the task has nobody.
  const leaver = opened?.assignedToId && !people.some((u) => u.id === opened.assignedToId) ? opened : null;
  const records = useMemo(() => projects.filter((p) => p.stage !== CANCELLED || p.id === form.projectId), [projects, form.projectId]);

  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const saving = create.isPending || edit.isPending;
  const problem = taskProblem(form);

  function save() {
    if (problem || saving) return;
    const input = { ...form, title: form.title.trim(), details: form.details.trim() };
    if (opened) edit.mutate({ opened, input }, { onSuccess: onClose });
    else create.mutate(input, { onSuccess: onClose });
  }

  const inputClass =
    "w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors";
  const labelClass = "block text-sm text-text-primary mb-1";
  const reassigned = opened && form.assignedToId !== opened.assignedToId;
  const hint = form.assignedToId === me?.id ? "Your own task: it closes as soon as you mark it done."
    : reassigned && opened.status === "Waiting for check" ? "The new person starts again, so the work waiting for your check goes back to To do."
    : "They get a notification as soon as you save. You check the work when they're done.";

  return (
    <Modal
      open
      onClose={onClose}
      title={opened ? `Edit ${opened.number}` : "New task"}
      maxWidth="max-w-lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!problem || saving}>{saving ? "Saving…" : opened ? "Save" : "Give task"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="task-title">Task *</label>
          <input id="task-title" className={inputClass} value={form.title} autoFocus maxLength={200} placeholder="What needs doing? e.g. Send the revised quote to the builder" onChange={(e) => set("title", e.target.value)} />
        </div>
        <div>
          <label className={labelClass} htmlFor="task-details">Details</label>
          <textarea id="task-details" className={`${inputClass} resize-none`} rows={4} value={form.details} placeholder="Anything they need to know to finish it" onChange={(e) => set("details", e.target.value)} />
        </div>
        <Select label="Give to *" className={inputClass} value={form.assignedToId ?? ""} onChange={(e) => set("assignedToId", e.target.value ? Number(e.target.value) : null)}>
          <option value="">Pick a person</option>
          {leaver && <option value={leaver.assignedToId!}>{`${leaver.assignedToName} (no longer active)`}</option>}
          {people.map((u) => <option key={u.id} value={u.id}>{u.id === me?.id ? `${u.fullName} (you)` : u.fullName}</option>)}
        </Select>
        <p className="!mt-1.5 text-xs text-text-muted">{hint}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DatePicker label="Due date" className={inputClass} placeholder="No due date" value={form.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} />
          <Select label="Priority" className={inputClass} value={form.priority} onChange={(e) => set("priority", e.target.value as TaskPriority)}>
            {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </div>
        <Select label="CRM record" className={inputClass} value={form.projectId ?? ""} onChange={(e) => set("projectId", e.target.value ? Number(e.target.value) : null)}>
          <option value="">Not linked</option>
          {records.map((p) => <option key={p.id} value={p.id}>{p.siteAddress ? `${p.customerName}, ${p.siteAddress}` : p.customerName}</option>)}
        </Select>
      </div>
    </Modal>
  );
}
