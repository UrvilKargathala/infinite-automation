"use client";

import { useState } from "react";

/** For number boxes in tight rows (quote lines, pickers). Text inputs, so there are no spinner arrows. */
const boxClass = "bg-white border rounded py-1 px-2 text-sm focus:outline-none";

/**
 * A number the user can clear and retype. Zero shows as an empty box, and an empty box means 0. With `min` 1 (the
 * pickers' "how many") an empty box or a 0 is not passed on, and the last number comes back when the box is left.
 */
export function NumberBox({ value, onChange, label, min = 0, max, whole = false, invalid = false, className = "" }: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  min?: 0 | 1;
  max?: number;
  whole?: boolean;
  /** Red border; say what is wrong next to the box. */
  invalid?: boolean;
  className?: string;
}) {
  // What is being typed, kept as text so "", "12." and "0.5" survive. Null when the box isn't being edited.
  const [text, setText] = useState<string | null>(null);

  function type(raw: string) {
    const next = raw.replace(/[,\s]/g, "");
    if (!(whole ? /^\d*$/ : /^\d*\.?\d*$/).test(next)) return;
    if (next === "" || next === ".") {
      setText(next);
      if (min === 0) onChange(0);
      return;
    }
    const n = max === undefined ? Number(next) : Math.min(max, Number(next));
    setText(n === Number(next) ? next : String(n));
    if (n >= min) onChange(n);
  }

  return (
    <input
      type="text"
      inputMode={whole ? "numeric" : "decimal"}
      aria-label={label}
      aria-invalid={invalid || undefined}
      className={`${boxClass} ${invalid ? "border-danger" : "border-border focus:border-brand-blue"} ${className}`}
      value={text ?? (value === 0 ? "" : String(value))}
      onFocus={(e) => e.target.select()}
      onChange={(e) => type(e.target.value)}
      onBlur={() => setText(null)}
    />
  );
}
