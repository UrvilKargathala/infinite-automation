"use client";

import { Ban, CheckCircle2, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useTaskActions } from "@/lib/hooks/useTasks";
import { canManageTask, isOpenTask, isOwnTask } from "@/lib/utils/tasks";
import type { Task } from "@/types";

export type ReasonStep = "sendBack" | "cancel" | "reopen";

const REASON: Record<ReasonStep, { title: string; placeholder: string; confirm: string; icon: typeof Ban }> = {
  sendBack: { title: "What still needs doing?", placeholder: "e.g. The site address on page 2 is wrong", confirm: "Send back", icon: Undo2 },
  cancel: { title: "Why is this cancelled?", placeholder: "e.g. The customer changed their mind", confirm: "Cancel task", icon: Ban },
  reopen: { title: "Why does it need reopening?", placeholder: "e.g. The customer found another problem", confirm: "Reopen", icon: RotateCcw },
};

const box = "rounded-2xl border border-border p-4 space-y-3";
const area = "w-full bg-white border border-border rounded-lg py-2 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none resize-none";
const quiet = "inline-flex items-center gap-1.5 text-sm text-text-secondary transition-colors";

/** The next step for whoever is looking: mark as done, or check it (finalise / send back), and cancel or reopen for the giver. */
export function TaskActions({ task, note, setNote, asking, setAsking }: {
  task: Task;
  note: string;
  setNote: (v: string) => void;
  /** The step whose reason is being typed. */
  asking: ReasonStep | null;
  setAsking: (s: ReasonStep | null) => void;
}) {
  const me = useAuthStore((s) => s.user);
  const { step } = useTaskActions();
  if (!me) return null;

  const manage = canManageTask(task, me);
  const mine = task.assignedToId === me.id;
  const other = (id: number | null, name: string | null, fallback: string) => (id === me.id ? "you" : name ?? fallback);
  const ask = (s: ReasonStep) => { setNote(""); setAsking(s); };

  if (asking) {
    const { title, placeholder, confirm, icon } = REASON[asking];
    return (
      <div className={box}>
        <label htmlFor="task-reason" className="block text-sm text-text-primary">{title}</label>
        <textarea id="task-reason" autoFocus className={area} rows={3} value={note} placeholder={placeholder} onChange={(e) => setNote(e.target.value)} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1 justify-center" onClick={() => { setNote(""); setAsking(null); }}>Back</Button>
          <Button icon={icon} disabled={!note.trim() || step.isPending} className="flex-1 justify-center" onClick={() => step.mutate({ id: task.id, action: asking, note: note.trim() })}>
            {step.isPending ? "Saving…" : confirm}
          </Button>
        </div>
        {!mine && task.assignedToName && <p className="text-xs text-text-muted">{task.assignedToName} will be notified.</p>}
      </div>
    );
  }

  return (
    <>
      {task.status === "To do" && mine && (
        <div className={box}>
          <label htmlFor="task-note" className="block text-sm text-text-primary">Finished?</label>
          <textarea id="task-note" className={area} rows={3} value={note} placeholder="What did you do? e.g. Sent the quote and called the builder to confirm" onChange={(e) => setNote(e.target.value)} />
          <Button icon={CheckCircle2} disabled={!note.trim() || step.isPending} className="w-full justify-center" onClick={() => step.mutate({ id: task.id, action: "submit", note: note.trim() })}>
            {step.isPending ? "Saving…" : "Mark as done"}
          </Button>
          <p className="text-xs text-text-muted">
            {isOwnTask(task) ? "This is your own task, so it closes straight away." : `${(task.givenByActive && task.givenByName) || "An admin"} will be told, and checks it.`}
          </p>
        </div>
      )}

      {task.status === "Waiting for check" && manage && (
        <div className={box}>
          <div className="text-sm text-text-primary">Check this work</div>
          <p className="text-xs text-text-secondary">Finalise it if it&apos;s done properly, or send it back and say what&apos;s missing.</p>
          <div className="flex gap-2">
            <Button variant="secondary" icon={Undo2} disabled={step.isPending} className="flex-1 justify-center" onClick={() => ask("sendBack")}>Send back</Button>
            <Button icon={CheckCircle2} disabled={step.isPending} className="flex-1 justify-center" onClick={() => step.mutate({ id: task.id, action: "finalise" })}>
              {step.isPending ? "Saving…" : "Finalise"}
            </Button>
          </div>
        </div>
      )}
      {task.status === "Waiting for check" && !manage && (
        <p className="rounded-2xl bg-surface-alt px-4 py-3 text-sm text-text-secondary">
          Waiting for {task.givenByActive ? other(task.givenById, task.givenByName, "the giver") : "an admin"} to check it.
        </p>
      )}

      {manage && isOpenTask(task) && <button onClick={() => ask("cancel")} className={`${quiet} hover:text-danger`}><Ban size={15} /> Cancel this task</button>}
      {manage && !isOpenTask(task) && <button onClick={() => ask("reopen")} className={`${quiet} hover:text-text-primary`}><RotateCcw size={15} /> Reopen this task</button>}
    </>
  );
}
