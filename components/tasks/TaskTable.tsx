import { ScrollArea } from "@/components/ui/ScrollArea";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { AGE_TONE_CLASS } from "@/lib/utils/complaints";
import { TASK_PRIORITY_COLOR, TASK_STATUS_COLOR, taskDue } from "@/lib/utils/tasks";
import type { Task } from "@/types";

function Person({ name, myName }: { name: string | null; myName: string }) {
  if (!name) return <span className="text-warning">Nobody</span>;
  return <span className="inline-flex items-center gap-2 text-text-primary whitespace-nowrap"><Avatar name={name} size="xs" />{name === myName ? "You" : name}</span>;
}

export function TaskTable({ tasks, myName, empty, onOpen }: { tasks: Task[]; myName: string; empty: string; onOpen: (id: number) => void }) {
  return (
    <ScrollArea>
      <table className="w-full min-w-[820px]">
        <thead>
          <tr className="bg-surface-alt text-left text-xs uppercase tracking-wider text-text-muted">
            {["No.", "Task", "Given to", "Given by", "Priority", "Due", "Status"].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {tasks.length === 0 ? (
            <tr><td colSpan={7} className="text-center text-text-muted py-14 text-sm">{empty}</td></tr>
          ) : tasks.map((t) => {
            const due = taskDue(t);
            return (
              <tr key={t.id} onClick={() => onOpen(t.id)} className="border-t border-border/60 hover:bg-surface-alt cursor-pointer transition-colors text-sm">
                <td className="px-4 py-3 font-numeric tabular-nums text-xs text-brand-blue whitespace-nowrap">{t.number}</td>
                <td className="px-4 py-3 max-w-[300px]">
                  {/* A real button, so the task also opens from the keyboard. The row handles the click. */}
                  <button type="button" className="block w-full truncate text-left text-text-primary" title={t.title}>{t.title}</button>
                  {t.projectName && <div className="text-xs text-text-muted truncate">{t.projectName}</div>}
                </td>
                <td className="px-4 py-3"><Person name={t.assignedToName} myName={myName} /></td>
                <td className="px-4 py-3"><Person name={t.givenByName} myName={myName} /></td>
                <td className="px-4 py-3"><Badge color={TASK_PRIORITY_COLOR[t.priority]}>{t.priority}</Badge></td>
                <td className={`px-4 py-3 whitespace-nowrap ${due ? AGE_TONE_CLASS[due.tone] : "text-text-muted"}`}>{due?.label ?? "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <Badge color={TASK_STATUS_COLOR[t.status]}>{t.status}</Badge>
                  {t.sendBackReason && <div className="text-xs text-danger mt-1">Sent back</div>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ScrollArea>
  );
}
