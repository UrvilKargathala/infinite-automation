"use client";

import { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { usePipelineStages } from "@/lib/hooks/usePipelineStages";
import { STAGE_INQUIRY } from "@/lib/utils/pipeline";
import type { ProjectStage } from "@/types";
import { Select } from "@/components/ui/Select";
import { useAssignees } from "@/lib/hooks/useAssignees";

export interface NewProjectData {
  customerId: number;
  customerName: string;
  siteAddress: string;
  assigned: string;
  architect: string;
  stage: ProjectStage;
}

interface Props {
  open: boolean;
  onClose: () => void;
  defaultStage?: ProjectStage;
  /** Resolve when saved; reject to keep the modal open (the caller shows the error). */
  onSave: (data: NewProjectData) => Promise<unknown>;
}

export function ProjectModal({ open, onClose, defaultStage, onSave }: Props) {
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [siteAddress, setSiteAddress] = useState("");
  const [assigned, setAssigned] = useState("");
  const { names: assignees, defaultName } = useAssignees(assigned);
  const [architect, setArchitect] = useState("");
  const { stages } = usePipelineStages();
  const [stage, setStage] = useState<ProjectStage>(STAGE_INQUIRY);

  useEffect(() => {
    if (!open) return;
    setCustomerId(null);
    setCustomerName("");
    setSiteAddress("");
    setAssigned("");
    setArchitect("");
    setStage(defaultStage ?? STAGE_INQUIRY);
  }, [open, defaultStage]);

  // Users can load after the modal opens — fill the default assignee once they arrive.
  useEffect(() => {
    if (open && !assigned && defaultName) setAssigned(defaultName);
  }, [open, assigned, defaultName]);

  const [saving, setSaving] = useState(false);

  // Close only once the record exists, so the board already shows the new card.
  async function handleSave() {
    if (!customerId || saving) return;
    setSaving(true);
    try {
      await onSave({
        customerId,
        customerName: customerName.trim(),
        siteAddress: siteAddress.trim(),
        assigned,
        architect: architect.trim(),
        stage,
      });
      onClose();
    } catch {
      // The store already toasted the error; keep the form open.
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors";
  const labelClass = "block text-sm text-text-primary mb-1";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={stage === STAGE_INQUIRY ? "New inquiry" : `New CRM record · ${stage}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!customerId || saving}>{saving ? "Saving…" : "Save"}</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <CustomerPicker
            value={customerId}
            onChange={(id, name) => { setCustomerId(id); setCustomerName(name); }}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass}>Site address</label>
          <input className={inputClass} value={siteAddress} onChange={(e) => setSiteAddress(e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Assigned to</label>
          <Select className={inputClass} value={assigned} onChange={(e) => setAssigned(e.target.value)}>
            {assignees.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </div>
        <div>
          <label className={labelClass}>Architect (optional)</label>
          <input className={inputClass} value={architect} onChange={(e) => setArchitect(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass}>Initial stage</label>
          <Select className={inputClass} value={stage} onChange={(e) => setStage(e.target.value as ProjectStage)}>
            {stages.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
          </Select>
        </div>
      </div>
    </Modal>
  );
}
