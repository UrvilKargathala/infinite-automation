"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StateCityFields } from "@/components/customers/CustomerFields";

const placeClass =
  "w-full glass-control border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors";
import type { Architect, ArchitectInput } from "@/types";

const EMPTY: ArchitectInput = { name: "", firm: "", phone: "", email: "", city: "", state: "", notes: "" };

/** Add / edit one architect. Closes only after a successful save (onSave resolves). */
export function ArchitectModal({ open, architect, onClose, onSave }: {
  open: boolean;
  architect: Architect | null;
  onClose: () => void;
  onSave: (data: ArchitectInput) => Promise<void>;
}) {
  const [form, setForm] = useState<ArchitectInput>(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(architect ? { name: architect.name, firm: architect.firm, phone: architect.phone, email: architect.email, city: architect.city, state: architect.state, notes: architect.notes } : EMPTY);
  }, [open, architect]);

  const set = (k: keyof ArchitectInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function handleSave() {
    if (!form.name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={architect ? "Edit architect" : "Add architect"}
      maxWidth="max-w-lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!form.name.trim() || saving}>{saving ? "Saving…" : architect ? "Save" : "Add"}</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <Input label="Architect name *" value={form.name} onChange={set("name")} placeholder="e.g. Rahul Mehta" autoFocus={!architect} />
        </div>
        <Input label="Firm / studio" value={form.firm} onChange={set("firm")} placeholder="e.g. Studio Mehta" />
        <StateCityFields
          state={form.state}
          city={form.city}
          onChange={({ state, city }) => setForm((f) => ({ ...f, state, city }))}
          inputClass={placeClass}
          labelClass="block text-sm text-text-primary mb-1"
        />
        <Input label="Mobile number" value={form.phone} onChange={set("phone")} inputMode="tel" />
        <Input label="Email" value={form.email} onChange={set("email")} type="email" />
        <div className="sm:col-span-2">
          <label className="block text-sm text-text-primary mb-1">Notes</label>
          <textarea
            className="w-full glass-control border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors"
            rows={3}
            value={form.notes}
            onChange={set("notes")}
          />
        </div>
        {architect && form.name.trim() !== architect.name && (
          <p className="sm:col-span-2 text-xs text-text-secondary">
            Renaming also updates the architect on every customer and CRM record that uses &ldquo;{architect.name}&rdquo;.
          </p>
        )}
      </div>
    </Modal>
  );
}
