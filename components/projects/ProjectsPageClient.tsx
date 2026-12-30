"use client";

import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Search, Plus, Download, SlidersHorizontal, UserPlus, Hourglass } from "lucide-react";
import { needsFollowUp } from "@/lib/utils/dashboardMetrics";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { Num } from "@/components/ui/Num";
import { IconButton } from "@/components/ui/IconButton";
import { Button } from "@/components/ui/Button";
import { AssigneeStack } from "@/components/tickets/AssigneeStack";
import { KanbanBoard } from "@/components/projects/KanbanBoard";
import { CrmSummary } from "@/components/projects/CrmSummary";
import { CrmTabs } from "@/components/layout/CrmTabs";
import { confirmStageMove } from "@/components/projects/confirmStageMove";
import { StageModal } from "@/components/projects/StageModal";
import { ProjectModal, type NewProjectData } from "@/components/projects/ProjectModal";
import { ProjectPanel } from "@/components/projects/ProjectPanel";
import { CustomerModal } from "@/components/customers/CustomerModal";
import { useCustomerStore } from "@/lib/store/useCustomerStore";
import { ProjectsSkeleton } from "@/components/projects/ProjectsSkeleton";
import { usePipelineStages, STAGES_QUERY_KEY } from "@/lib/hooks/usePipelineStages";
import { CANCELLED, STAGE_INQUIRY } from "@/lib/utils/pipeline";
import type { PipelineStage, Project, ProjectStage } from "@/types";
import * as XLSX from "xlsx";
import { apiSend, errorMessage } from "@/lib/apiSend";
import { refreshDeals } from "@/lib/refreshDeals";
import { Select } from "@/components/ui/Select";

export function ProjectsPageClient() {
  const { projects, add, update, remove, updateStage, loaded } = useProjectStore();
  const { stages, isLoading: stagesLoading } = usePipelineStages();
  const queryClient = useQueryClient();
  const [stageModal, setStageModal] = useState<{ open: boolean; editing: PipelineStage | null }>({ open: false, editing: null });

  const loading = !loaded || stagesLoading;
  const [filterOpen, setFilterOpen] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);

  const [search, setSearch] = useState("");
  const [staleOnly, setStaleOnly] = useState(false);
  const [stageFilter, setStageFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const addCustomer = useCustomerStore((s) => s.add);
  const [defaultStage, setDefaultStage] = useState<ProjectStage>(STAGE_INQUIRY);
  const [panelProjectId, setPanelProjectId] = useState<number | null>(null);
  const panelProject = projects.find((p) => p.id === panelProjectId) ?? null;
  const [panelOpen, setPanelOpen] = useState(false);

  // ?open=<id> (from a notification or search result) opens that record's chat.
  // Watches the query so a notification clicked while already on /crm still opens the right record.
  const searchParams = useSearchParams();
  useEffect(() => {
    const openId = Number(searchParams.get("open"));
    if (openId) {
      setPanelProjectId(openId);
      setPanelOpen(true);
    } else return;
    window.history.replaceState(null, "", "/crm");
  }, [searchParams]);

  // A record made or assigned since this list loaded isn't in it yet, which is usually the case for a notification.
  const missingId = loaded && panelOpen && panelProjectId !== null && !panelProject ? panelProjectId : null;
  useEffect(() => {
    if (missingId === null) return;
    let current = true;
    refreshDeals().then(() => {
      if (!current || useProjectStore.getState().projects.some((p) => p.id === missingId)) return;
      setPanelOpen(false);
      setPanelProjectId(null);
      toast.error("This CRM record couldn't be opened. It may have been deleted.");
    });
    return () => { current = false; };
  }, [missingId]);

  const assignees = useMemo(() => {
    const map = new Map<string, number>();
    projects.forEach((p) => map.set(p.assigned, (map.get(p.assigned) ?? 0) + 1));
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  }, [projects]);

  const filtered = useMemo(() => {
    let list = projects;
    if (!showCancelled && stageFilter !== CANCELLED) list = list.filter((p) => p.stage !== CANCELLED);
    if (assigneeFilter) list = list.filter((p) => p.assigned === assigneeFilter);
    if (stageFilter) list = list.filter((p) => p.stage === stageFilter);
    if (staleOnly) list = list.filter((p) => needsFollowUp(p, stages));
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) => p.customerName.toLowerCase().includes(q) || p.siteAddress.toLowerCase().includes(q)
      );
    }
    return list;
  }, [projects, showCancelled, assigneeFilter, stageFilter, search, staleOnly, stages]);
  const staleCount = useMemo(() => projects.filter((p) => needsFollowUp(p, stages)).length, [projects, stages]);

  async function deleteStage(stage: PipelineStage) {
    if (!(await confirmDialog({ title: `Delete the "${stage.name}" stage?`, message: "This can't be undone.", confirmLabel: "Delete", tone: "danger" }))) return;
    try {
      await apiSend("DELETE", `/api/pipeline-stages/${stage.id}`, undefined, "Couldn't delete the stage");
    } catch (err) {
      return toast.error(errorMessage(err));
    }
    await queryClient.invalidateQueries({ queryKey: STAGES_QUERY_KEY });
    toast.success(`Deleted "${stage.name}" stage`);
  }

  // Dragging a card forward asks whether the stage(s) it leaves are completed; "Not yet" leaves it where it was.
  async function moveStage(id: number, stage: ProjectStage) {
    const p = projects.find((x) => x.id === id);
    if (!p || p.stage === stage) return;
    if (!(await confirmStageMove(stages, p, stage))) return;
    await updateStage(id, stage);
  }

  function openAdd(stage: ProjectStage) {
    setDefaultStage(stage);
    setModalOpen(true);
  }

  function openEdit(project: Project) {
    setPanelProjectId(project.id);
    setPanelOpen(true);
  }

  async function handleCreate(data: NewProjectData) {
    await add(data);
    toast.success("Added to CRM");
  }

  async function handlePanelSave(id: number, patch: Partial<Omit<Project, "id">>, opened: Project) {
    // A stage-only change (the panel's stage dropdown, Cancel) moves the card at once, like dragging does;
    // updateStage reverts and explains if the server refuses.
    const keys = Object.keys(patch);
    if (keys.length === 1 && patch.stage !== undefined) {
      await updateStage(id, patch.stage);
      return;
    }
    try {
      await update(id, patch, opened);
      toast.success("Saved");
    } catch (err) {
      toast.error(errorMessage(err));
      throw err; // the panel keeps its form open
    }
  }

  function handleExport() {
    const data = filtered.map((p, i) => ({
      "Sr. No": i + 1,
      Customer: p.customerName,
      "Site Address": p.siteAddress,
      Architect: p.architect,
      Stage: p.stage,
      "Assigned To": p.assigned,
      "Last Stage Change": p.lastStageChange.slice(0, 10),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CRM");
    XLSX.writeFile(wb, "infinite_crm_export.xlsx");
    toast.success("CRM exported");
  }

  function handleDelete(id: number) {
    remove(id)
      .then(() => toast.success("Removed from CRM"))
      .catch((err) => toast.error(errorMessage(err)));
  }

  const cancelledCount = projects.filter((p) => p.stage === CANCELLED).length;

  if (loading) return <ProjectsSkeleton />;

  return (
    <div>
      <CrmTabs />
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-3xl font-medium text-text-primary">CRM</h1>
          <p className="text-sm text-text-secondary mt-1">Inquiry to install — drag cards between stages</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="secondary" icon={UserPlus} onClick={() => setCustomerModalOpen(true)}>New Customer</Button>
          <Button icon={Plus} onClick={() => openAdd(STAGE_INQUIRY)}>New Inquiry</Button>
        </div>
      </div>

      <CrmSummary projects={projects} stages={stages} />

      {/* Kanban board wrapper card */}
      <div className="glass rounded-3xl p-3 sm:p-6">
        {/* Board header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <div className="text-lg text-text-primary">CRM Pipeline</div>
            <div className="text-xs text-text-muted">
              {/* Same rule as the Total Active card: cancelled records are counted apart. */}
              <Num>{projects.length - cancelledCount}</Num> active
              {cancelledCount > 0 && <> · <Num>{cancelledCount}</Num> cancelled</>}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <IconButton icon={Download} ariaLabel="Export" onClick={handleExport} />
            <div className="relative">
              <IconButton icon={SlidersHorizontal} ariaLabel="Filter by assignee" onClick={() => setFilterOpen((o) => !o)} />
              {filterOpen && (
                <div className="absolute mt-2 right-0 glass-pop rounded-2xl p-3 z-50">
                  <AssigneeStack
                    assignees={assignees}
                    selected={assigneeFilter}
                    onToggle={(name) => setAssigneeFilter((prev) => (prev === name ? null : name))}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="relative w-full sm:w-auto">
            <Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 pointer-events-none text-text-secondary" />
            <input
              className="w-full sm:w-64 glass-control border border-border rounded-lg py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors"
              placeholder="Search CRM..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            className="glass-control border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary focus:border-brand-blue focus:outline-none transition-colors"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">All stages</option>
            {stages.map((s) => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
            <option value={CANCELLED}>{CANCELLED}</option>
          </Select>
          <label className="flex items-center gap-2 text-sm text-text-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(e) => setShowCancelled(e.target.checked)}
              className="w-4 h-4 rounded border-border text-brand-blue focus:ring-brand-blue accent-[#1C5FCC]"
            />
            Show cancelled
          </label>
          <button
            onClick={() => setStaleOnly((v) => !v)}
            aria-pressed={staleOnly}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm border transition-colors ${staleOnly ? "bg-warning/25 text-warning border-warning" : "bg-warning/10 text-warning border-warning/30 hover:bg-warning/20"}`}
          >
            <Hourglass size={14} /> Needs follow-up <Num>{staleCount}</Num>
          </button>
        </div>

        {/* Columns */}
        <KanbanBoard
          projects={filtered}
          stages={stages}
          stageFilter={stageFilter}
          hideEmpty={Boolean(assigneeFilter) || search.trim() !== "" || staleOnly}
          showCancelled={showCancelled || stageFilter === CANCELLED}
          onMoveStage={moveStage}
          onAddProject={openAdd}
          onEditProject={openEdit}
          onAddStage={() => setStageModal({ open: true, editing: null })}
          onRenameStage={(stage) => setStageModal({ open: true, editing: stage })}
          onDeleteStage={deleteStage}
        />
      </div>

      <StageModal
        open={stageModal.open}
        editing={stageModal.editing}
        stages={stages}
        onClose={() => setStageModal({ open: false, editing: null })}
      />

      {/* Same full customer form and store as the Customers page, so the new customer shows up there straight away. */}
      <CustomerModal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        customer={null}
        onSave={async (data) => { const c = await addCustomer(data); toast.success(`${c.name} added to Customers`); }}
      />

      <ProjectModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultStage={defaultStage}
        onSave={handleCreate}
      />

      <ProjectPanel
        open={panelOpen}
        onClose={() => { setPanelOpen(false); setPanelProjectId(null); }}
        project={panelProject}
        projects={projects}
        onSave={handlePanelSave}
        onDelete={handleDelete}
      />
    </div>
  );
}
