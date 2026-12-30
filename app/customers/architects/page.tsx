"use client";

import { ScrollArea } from "@/components/ui/ScrollArea";
import { useMemo, useState } from "react";
import { Search, Plus, Download, PencilRuler, Users2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { StatCard } from "@/components/ui/StatCard";
import { TablePageSkeleton } from "@/components/ui/TablePageSkeleton";
import { CustomerTabs } from "@/components/layout/CustomerTabs";
import { ArchitectModal } from "@/components/architects/ArchitectModal";
import { useArchitects } from "@/lib/hooks/useArchitects";
import { useCustomerStore } from "@/lib/store/useCustomerStore";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { exportSheet } from "@/lib/utils/tableExport";
import type { Architect, ArchitectInput } from "@/types";

const th = "px-4 py-3 text-left text-xs uppercase tracking-wider text-text-muted font-normal";
const td = "px-4 py-3 text-sm";

export default function ArchitectsPage() {
  const { architects, isLoading, isError, add, update, remove } = useArchitects();
  const customers = useCustomerStore((s) => s.customers);
  const projects = useProjectStore((s) => s.projects);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Architect | null>(null);

  // Customers and CRM records link to an architect by name.
  const usage = useMemo(() => {
    const count = (list: { architect?: string }[], name: string) => list.filter((x) => x.architect?.trim().toLowerCase() === name.toLowerCase()).length;
    return new Map(architects.map((a) => [a.id, { customers: count(customers, a.name), projects: count(projects, a.name) }]));
  }, [architects, customers, projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return architects;
    return architects.filter((a) => [a.name, a.firm, a.city, a.state, a.phone, a.email].some((v) => v.toLowerCase().includes(q)));
  }, [architects, search]);

  const linkedCustomers = customers.filter((c) => c.architect?.trim()).length;

  async function handleSave(data: ArchitectInput) {
    try {
      if (editing) await update(editing.id, data);
      else await add(data);
      toast.success(editing ? "Architect updated" : "Architect added");
      setModalOpen(false);
      setEditing(null);
      // The server renamed the architect on customers and CRM records too. Left as they were, these lists would offer the old name again.
      if (editing && editing.name !== data.name.trim()) {
        const old = editing.name.trim().toLowerCase();
        const rename = <T extends { architect: string }>(x: T): T => (x.architect?.trim().toLowerCase() === old ? { ...x, architect: data.name.trim() } : x);
        useCustomerStore.setState((s) => ({ customers: s.customers.map(rename) }));
        useProjectStore.setState((s) => ({ projects: s.projects.map(rename) }));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the architect");
    }
  }

  async function handleDelete(a: Architect) {
    const u = usage.get(a.id);
    const used = (u?.customers ?? 0) + (u?.projects ?? 0);
    if (!(await confirmDialog({
      title: `Delete ${a.name}?`,
      message: used ? `${used} customer / CRM record${used === 1 ? "" : "s"} keep the name as text.` : "This can't be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    }))) return;
    try {
      await remove(a.id);
      toast.success("Architect deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete the architect");
    }
  }

  function handleExport() {
    exportSheet(
      filtered.map((a) => ({
        Name: a.name, Firm: a.firm, City: a.city, State: a.state, Mobile: a.phone, Email: a.email,
        Customers: usage.get(a.id)?.customers ?? 0, "CRM records": usage.get(a.id)?.projects ?? 0, Notes: a.notes,
      })),
      "Architects",
      "infinite_architects_export.xlsx",
      "architects",
    );
  }

  if (isLoading) return <TablePageSkeleton statCards={2} />;

  return (
    <div>
      <CustomerTabs />
      <h1 className="text-3xl font-medium text-text-primary">Architects</h1>
      <p className="text-sm text-text-secondary mt-1">Architects and studios who refer work, and the customers linked to them</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-6 sm:mt-8">
        <StatCard label="Total architects" value={architects.length} icon={PencilRuler} />
        <StatCard label="Customers with an architect" value={linkedCustomers} icon={Users2} />
      </div>

      <div className="glass rounded-3xl overflow-hidden mt-6">
        <div className="p-3 sm:p-4 border-b border-border flex items-center gap-3 flex-wrap">
          <div className="relative w-full sm:w-auto">
            <Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 pointer-events-none text-text-secondary" />
            <input
              className="w-full sm:w-64 glass-control border border-border rounded-lg py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors"
              placeholder="Search architects..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="secondary" icon={Download} onClick={handleExport}>Export</Button>
            <Button icon={Plus} onClick={() => { setEditing(null); setModalOpen(true); }}>Add architect</Button>
          </div>
        </div>

        <ScrollArea>
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="bg-surface-alt">
                <th className={th}>Name</th><th className={th}>Firm</th><th className={th}>City</th><th className={th}>Mobile</th>
                <th className={th}>Email</th><th className={th}>Customers</th><th className={th}>CRM</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isError ? (
                <tr><td colSpan={8} className="text-center text-danger py-12">Couldn&apos;t load architects. Refresh to try again.</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} className="text-center text-text-muted py-12">
                  {architects.length ? "No architects match your search" : "No architects yet. Click “Add architect” to add the first one."}
                </td></tr>
              ) : filtered.map((a) => (
                <tr key={a.id} className="border-t border-border hover:bg-surface-alt transition-colors">
                  <td className={`${td} text-text-primary`}>{a.name}</td>
                  <td className={`${td} text-text-secondary`}>{a.firm || "—"}</td>
                  <td className={`${td} text-text-secondary`}>{[a.city, a.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className={`${td} text-text-secondary`}>{a.phone || "—"}</td>
                  <td className={`${td} text-text-secondary`}>{a.email || "—"}</td>
                  <td className={`${td} text-text-primary tabular-nums`}>{usage.get(a.id)?.customers ?? 0}</td>
                  <td className={`${td} text-text-primary tabular-nums`}>{usage.get(a.id)?.projects ?? 0}</td>
                  <td className={`${td} text-right`}>
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => { setEditing(a); setModalOpen(true); }} className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-alt hover:text-text-primary transition-colors" title="Edit">
                        <Pencil size={16} />
                      </button>
                      <button onClick={() => handleDelete(a)} className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-alt hover:text-danger transition-colors" title="Delete">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </div>

      <ArchitectModal open={modalOpen} architect={editing} onClose={() => { setModalOpen(false); setEditing(null); }} onSave={handleSave} />
    </div>
  );
}
