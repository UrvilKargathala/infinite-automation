"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { CustomerFormFields, useCustomerForm } from "./CustomerForm";
import type { Customer, CustomerInput } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  customer: Customer | null;
  /** Resolve when saved; reject to keep the modal open (the caller shows the error). */
  onSave: (data: CustomerInput, opened: Customer | null) => Promise<unknown>;
}

export function CustomerModal({ open, onClose, customer, onSave }: Props) {
  const form = useCustomerForm(customer, open);

  const [saving, setSaving] = useState(false);

  // Close only once the save has landed, so the list behind already shows the new row.
  async function handleSave() {
    if (!form.valid || saving) return;
    setSaving(true);
    try {
      await onSave(form.toInput(), customer ? form.opened : null);
      onClose();
    } catch {
      // The store already toasted the error; keep the form so nothing typed is lost.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={customer ? "Edit customer" : "Add customer"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={!form.valid || saving}>{saving ? "Saving…" : customer ? "Save" : "Add"}</Button>
        </>
      }
    >
      <CustomerFormFields form={form} customer={customer} autoFocus={!customer} />
    </Modal>
  );
}
