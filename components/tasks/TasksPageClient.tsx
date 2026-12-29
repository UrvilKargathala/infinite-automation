"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ClipboardCheck, Download, ListChecks, ListTodo, Plus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { CrmTabs } from "@/components/layout/CrmTabs";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/ui/StatCard";
import { TablePageSkeleton } from "@/components/ui/TablePageSkeleton";
import { toISODate } from "@/components/ui/calendar";
import { useTasks } from "@/lib/hooks/useTasks";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { exportSheet } from "@/lib/utils/tableExport";
import { can } from "@/lib/utils/permissions";
import { plural } from "@/lib/utils/plural";
import { isOpenTask, isOverdueTask, isOwnTask, needsCheckBy } from "@/lib/utils/tasks";
import { TaskModal } from "./TaskModal";
import { TaskPanel } from "./TaskPanel";
import { TaskTable } from "./TaskTable";
import type { Task } from "@/types";

type View = "mine" | "check" | "given" | "all";
type Show = "Open" | "Done" | "Cancelled";

const EMPTY: Record<View, string> = {
  mine: "Nothing to do right now.",
  check: "Nothing is waiting for your check.",
  given: "You have no open tasks with other people.",
  all: "No open tasks.",
};

export function TasksPageClient() {
  const me = useAuthStore((s) => s.user);
  const { tasks, isLoading, isError, refetch } = useTasks();
  const [view, setView] = useState<View>("mine");
  const [show, setShow] = useState<Show>("Open");
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [modal, setModal] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });

  // Notifications and search link here as /tasks?open=<id>, the bell as ?view=check. Watched, so it works when already on this page.
  const searchParams = useSearchParams();
  useEffect(() => {
    const id = Number(searchParams.get("open"));
    const check = searchParams.get("view") === "check";
    if (!id && !check) return;
    if (id) setOpenId(id);
    if (check) setView("check");
    window.history.replaceState(null, "", "/tasks");
  }, [searchParams]);

  const open = tasks.find((t) => t.id === openId) ?? null;
  // A task given since this list loaded isn't in it yet, which is usual for a notification: look once more, then say so.
  const missingId = !isLoading && openId !== null && !open ? openId : null;
  useEffect(() => {
    if (missingId === null) return;
    let current = true;
    refetch().then(({ data }) => {
      if (!current || !data || data.some((t) => t.id === missingId)) return;
      setOpenId(null);
      toast.error("This task isn't with you any more.");
    });
    return () => { current = false; };
  }, [missingId, refetch]);

  const isAdmin = !!me && can(me.role, "manageAllTasks");
  const lists = useMemo<Record<View, Task[]>>(() => ({
    mine: tasks.filter((t) => t.assignedToId === me?.id),
    check: me ? tasks.filter((t) => needsCheckBy(t, me)) : [],
    given: tasks.filter((t) => t.givenById === me?.id && !isOwnTask(t)),
    all: tasks,
  }), [tasks, me]);

  const people = useMemo(() => [...new Set(lists[view].map((t) => t.assignedToName).filter((n): n is string => !!n))].sort(), [lists, view]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lists[view].filter((t) =>
      (view === "check" || (show === "Open" ? isOpenTask(t) : t.status === show)) &&
      (view === "mine" || !person || t.assignedToName === person) &&
      (!q || [t.number, t.title, t.details, t.projectName, t.assignedToName, t.givenByName].some((v) => (v ?? "").toLowerCase().includes(q))));
  }, [lists, view, show, search, person]);

  if (isLoading || !me) return <TablePageSkeleton statCards={isAdmin ? 4 : 3} />;

  const pick = (v: View) => { setView(v); setPerson(""); setShow("Open"); };
  /** Every card has this line, so their titles and numbers stay level. */
  const footer = (v: View, list: Task[]) => {
    const n = list.filter(isOverdueTask).length;
    return <div className={`mt-1 text-sm ${n ? "text-danger" : "text-text-muted"}`}>{v === "check" ? "Handed in to you" : n ? `${n} overdue` : "None overdue"}</div>;
  };
  const cards: { view: View; label: string; icon: typeof ListTodo }[] = [
    { view: "mine", label: "My tasks", icon: ListTodo },
    { view: "check", label: "To check", icon: ClipboardCheck },
    { view: "given", label: "Given by me", icon: Send },
    ...(isAdmin ? [{ view: "all" as const, label: "All open tasks", icon: ListChecks }] : []),
  ];
  const filtered = Boolean(search.trim() || (view !== "mine" && person));
  const empty = filtered ? "No tasks match these filters." : view !== "check" && show !== "Open" ? `No ${show.toLowerCase()} tasks.` : EMPTY[view];
  const control = "glass-control border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none transition-colors";
  const day = (v: string | null) => (v ? toISODate(new Date(v)) : "");

  function handleExport() {
    exportSheet(rows.map((t) => ({
      Number: t.number, Task: t.title, Details: t.details, "Given to": t.assignedToName ?? "", "Given by": t.givenByName ?? "", Priority: t.priority,
      Due: t.dueDate ?? "", Status: t.status, "CRM record": t.projectName ?? "", Given: day(t.createdAt), "Marked done": day(t.submittedAt), "What was done": t.doneNote,
      Closed: day(t.finishedAt), "Sent back reason": t.sendBackReason, "Cancel reason": t.cancelReason,
    })), "Tasks", "infinite_tasks_export.xlsx", "tasks");
  }

  return (
    <div>
      <CrmTabs />
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-3xl font-medium text-text-primary">Tasks</h1>
          <p className="text-sm text-text-secondary mt-1">Give work to someone, then check it when they say it&apos;s done</p>
        </div>
        <Button icon={Plus} onClick={() => setModal({ open: true, task: null })}>New task</Button>
      </div>

      {isError ? (
        <div className="glass rounded-3xl mt-6 p-10 text-center">
          <p className="text-sm text-text-secondary mb-4">Couldn&apos;t load the tasks. Check your connection and try again.</p>
          <Button variant="secondary" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : (
        <>
          <div className={`grid grid-cols-2 gap-3 sm:gap-4 mt-6 sm:mt-8 ${isAdmin ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            {cards.map((c) => {
              const list = lists[c.view].filter(isOpenTask);
              return <StatCard key={c.view} label={c.label} value={list.length} icon={c.icon} active={view === c.view} onClick={() => pick(c.view)} footer={footer(c.view, list)} />;
            })}
          </div>

          <div className="glass rounded-3xl overflow-hidden mt-6">
            <div className="p-3 sm:p-4 border-b border-border flex items-center gap-3 flex-wrap">
              {view === "check" ? <span className="text-sm text-text-primary">{plural(rows.length, "task")} waiting for your check</span> : (
                <div className="seg">
                  {(["Open", "Done", "Cancelled"] as const).map((s) => (
                    <button key={s} onClick={() => setShow(s)} aria-pressed={show === s} className={`seg-item px-3.5 py-1.5 text-sm ${show === s ? "is-active" : ""}`}>{s}</button>
                  ))}
                </div>
              )}
              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
                <Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 pointer-events-none text-text-secondary" />
                <input aria-label="Search tasks" className={`${control} w-full pl-9`} placeholder="Search tasks…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              {view !== "mine" && people.length > 1 && (
                <Select title="Given to" className={control} value={person} onChange={(e) => setPerson(e.target.value)}>
                  <option value="">Given to anyone</option>
                  {people.map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              )}
              <Button variant="secondary" icon={Download} onClick={handleExport} className="sm:ml-auto">Export</Button>
            </div>
            <TaskTable tasks={rows} myName={me.fullName} empty={empty} onOpen={setOpenId} />
          </div>
        </>
      )}

      <TaskPanel task={open} formOpen={modal.open} onClose={() => setOpenId(null)} onEdit={(t) => setModal({ open: true, task: t })} />
      <TaskModal open={modal.open} task={modal.task} onClose={() => setModal((m) => ({ ...m, open: false }))} />
    </div>
  );
}
