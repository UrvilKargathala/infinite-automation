"use client";

import { useState, useEffect } from "react";
import { KeyRound } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PasswordFields } from "@/components/users/PasswordFields";
import { isStrongPassword } from "@/lib/utils/passwordRules";
import type { Role, User, UserInput } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  user: User | null;
  assignableRoles: Role[];
  /** Resolve when saved; reject to keep the form open (the store shows the reason). */
  onSave: (data: UserInput) => Promise<void>;
}

export function UserModal({ open, onClose, user, assignableRoles, onSave }: Props) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("Purchase");
  const [status, setStatus] = useState<"Active" | "Inactive">("Active");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // Editing: the password section stays closed unless the admin chooses to set a new one.
  const [changePassword, setChangePassword] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (user) {
        setFullName(user.fullName);
        setEmail(user.email);
        setRole(user.role);
        setStatus(user.status);
      } else {
        setFullName("");
        setEmail("");
        setRole(assignableRoles[assignableRoles.length - 1] ?? "Purchase");
        setStatus("Active");
      }
      setPassword("");
      setConfirm("");
      setChangePassword(false);
    }
    // The page passes a new assignableRoles list on every render; reacting to it would wipe what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user]);

  const wantsPassword = !user || changePassword;
  const passwordOk = !wantsPassword || (isStrongPassword(password) && password === confirm);
  const canSave = Boolean(fullName.trim() && email.trim() && passwordOk);

  async function handleSave() {
    if (saving) return;
    const data: UserInput = {
      fullName: fullName.trim(),
      email: email.trim(),
      role,
      status,
      ...(wantsPassword ? { password } : {}),
    };
    setSaving(true);
    try {
      await onSave(data);
      onClose();
    } catch {
      // The store showed the reason; the form stays open so nothing typed is lost.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={user ? "Edit user" : "Add user"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!canSave || saving}>
            {saving ? "Saving…" : user ? "Save" : "Add user"}
          </Button>
        </>
      }
    >
      {!user && (
        <p className="text-sm text-text-secondary -mt-1 mb-4">Create a login for a teammate. They can sign in straight away with this password.</p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <Input label="Full name" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Input label="Email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Select label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {assignableRoles.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </Select>
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as "Active" | "Inactive")}>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </Select>

        <div className="sm:col-span-2 pt-1">
          {wantsPassword ? (
            <PasswordFields password={password} confirm={confirm} onChange={(pw, c) => { setPassword(pw); setConfirm(c); }} />
          ) : (
            <>
              {user?.hasPassword === false && <p className="text-sm text-danger mb-2">No password set yet, so this user can&apos;t sign in.</p>}
              <button
                type="button"
                onClick={() => setChangePassword(true)}
                className="inline-flex items-center gap-2 text-sm text-brand-blue hover:underline"
              >
                <KeyRound size={15} /> Set a new password
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
