"use client";

import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { useState, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import type { Ticket, TicketCategory, TicketPriority, TicketStatus } from "@/types";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { useAssignees } from "@/lib/hooks/useAssignees";

const categories: TicketCategory[] = ["Installation", "Repair", "Maintenance", "General"];
const priorities: TicketPriority[] = ["Low", "Medium", "High", "Urgent"];
const statuses: TicketStatus[] = ["Open", "In Progress", "On Hold", "Resolved", "Closed"];

interface Props {
  open: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  defaultStatus?: TicketStatus;
  onSave: (data: Omit<Ticket, "id">) => void;
  onDelete?: (id: number) => void;
}

export function TicketModal({ open, onClose, ticket, defaultStatus, onSave, onDelete }: Props) {
  const [subject, setSubject] = useState("");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState<TicketCategory>("General");
  const [priority, setPriority] = useState<TicketPriority>("Medium");
  const [status, setStatus] = useState<TicketStatus>("Open");
  const [assigned, setAssigned] = useState("");
  const { names: assignees, defaultName } = useAssignees(assigned);
  const [lastContact, setLastContact] = useState("");

  useEffect(() => {
    if (!open) return;
    if (ticket) {
      setSubject(ticket.subject);
      setCustomerId(ticket.customerId);
      setName(ticket.name);
      setCompany(ticket.company);
      setEmail(ticket.email);
      setPhone(ticket.phone);
      setCategory(ticket.category);
      setPriority(ticket.priority);
      setStatus(ticket.status);
      setAssigned(ticket.assigned);
      setLastContact(ticket.lastContact);
    } else {
      setSubject("");
      setCustomerId(null);
      setName("");
      setCompany("");
      setEmail("");
      setPhone("");
      setCategory("General");
      setPriority("Medium");
      setStatus(defaultStatus ?? "Open");
      setAssigned("");
      setLastContact(new Date().toISOString().slice(0, 10));
    }
  }, [open, ticket, defaultStatus]);

  // Users can load after the modal opens — fill the default assignee once they arrive.
  useEffect(() => {
    if (open && !assigned && defaultName) setAssigned(defaultName);
  }, [open, assigned, defaultName]);

  function handleSave() {
    if (!customerId) return;
    onSave({
      subject: subject.trim(),
      customerId,
      name: name.trim(),
      company: company.trim(),
      email: email.trim(),
      phone: phone.trim(),
      category,
      priority,
      status,
      assigned,
      lastContact,
    });
    onClose();
  }

  const inputClass =
    "w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors";
  const labelClass = "block text-sm text-text-primary mb-1";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        ticket ? (
          <div className="flex items-center gap-3">
            <span>Edit ticket</span>
            {onDelete && (
              <button
                onClick={async () => {
                  if (await confirmDialog({ title: "Delete this ticket?", message: "This can't be undone.", confirmLabel: "Delete", tone: "danger" })) {
                    onDelete(ticket.id);
                    onClose();
                  }
                }}
                className="text-text-muted hover:text-danger transition-colors"
                aria-label="Delete ticket"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        ) : "New ticket"
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!subject.trim() || !name.trim() || !customerId}>Save</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className={labelClass}>Subject</label>
          <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Dimmer switch not responding" />
        </div>
        <CustomerPicker
          value={customerId}
          onChange={(id, custName) => { setCustomerId(id); setCompany(custName); }}
        />
        <div>
          <label className={labelClass}>Contact name</label>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Email</label>
          <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Phone</label>
          <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Category</label>
          <Select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>
        <div>
          <label className={labelClass}>Priority</label>
          <Select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
            {priorities.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </div>
        <div>
          <label className={labelClass}>Status</label>
          <Select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as TicketStatus)}>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </div>
        <div>
          <label className={labelClass}>Assigned to</label>
          <Select className={inputClass} value={assigned} onChange={(e) => setAssigned(e.target.value)}>
            {assignees.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass}>Last contact</label>
          <DatePicker className={inputClass} value={lastContact} onChange={(e) => setLastContact(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
