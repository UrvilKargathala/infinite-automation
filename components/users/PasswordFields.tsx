"use client";

import { Check, Copy, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { PASSWORD_RULES, generatePassword } from "@/lib/utils/passwordRules";

/** Password + confirm, with a generator, copy button and a live rules checklist. */
export function PasswordFields({ password, confirm, onChange }: {
  password: string;
  confirm: string;
  onChange: (password: string, confirm: string) => void;
}) {
  const mismatch = confirm.length > 0 && confirm !== password;

  function generate() {
    const pw = generatePassword();
    onChange(pw, pw);
    navigator.clipboard?.writeText(pw).then(
      () => toast.success("Password generated and copied. Share it with the user."),
      () => toast.success("Password generated. Copy it to share with the user."),
    );
  }

  function copy() {
    if (!password) return;
    navigator.clipboard?.writeText(password).then(() => toast.success("Password copied"), () => toast.error("Couldn't copy"));
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm text-text-primary">Password</span>
          <button
            type="button"
            onClick={generate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 py-1 text-xs text-text-primary hover:border-brand-blue hover:text-brand-blue transition-colors"
          >
            <Wand2 size={13} /> Generate secure password
          </button>
        </div>
        <div className="relative">
          <PasswordInput
            value={password}
            onChange={(e) => onChange(e.target.value, confirm)}
            placeholder="Enter or generate a password"
            autoComplete="new-password"
            className="pr-20"
          />
          <button
            type="button"
            onClick={copy}
            disabled={!password}
            aria-label="Copy password"
            title="Copy password"
            className="absolute right-10 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-text-muted hover:text-text-primary disabled:opacity-40 transition-colors"
          >
            <Copy size={15} />
          </button>
        </div>
        <ul className="mt-2 space-y-1">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(password);
            return (
              <li key={r.label} className={`flex items-center gap-2 text-xs transition-colors ${ok ? "text-success" : "text-text-muted"}`}>
                <span className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${ok ? "bg-success border-success text-white" : "border-border"}`}>
                  {ok && <Check size={10} />}
                </span>
                {r.label}
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <PasswordInput
          label="Confirm password"
          value={confirm}
          onChange={(e) => onChange(password, e.target.value)}
          placeholder="Re-enter the password"
          autoComplete="new-password"
        />
        {mismatch && <p className="text-xs text-danger mt-1">Passwords don&apos;t match</p>}
      </div>
    </div>
  );
}
