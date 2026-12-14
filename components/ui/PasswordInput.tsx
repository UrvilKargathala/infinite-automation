"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Password field with an eye button that shows / hides what was typed. */
export function PasswordInput({ label, className = "", ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { label?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      {label && <label className="block text-sm text-text-primary mb-1">{label}</label>}
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          className={`w-full glass-control border border-border rounded-lg py-2.5 pl-3 ${className.includes("pr-") ? "" : "pr-11"} text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-text-muted hover:text-text-primary transition-colors"
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  );
}
