import * as XLSX from "xlsx";
import { isISODate } from "@/lib/utils/isoDate";

// Reading Excel files for the imports. A cell that can't be understood is reported, never turned into 0 or skipped.

/** Something in the file the user has to fix. `row` is the row number as Excel shows it. */
export interface ImportProblem { row: number; message: string }

export interface SheetRow {
  row: number;
  /** The first of these columns that has a value (header names ignore case and spaces around them), as it is in the file. */
  cell: (...headers: string[]) => unknown;
  /** The same, as trimmed text ("" when empty). */
  text: (...headers: string[]) => string;
}

/** The first sheet's rows. Rows with nothing in them are left out. */
export function readSheet(buf: ArrayBuffer): SheetRow[] {
  // `raw` keeps a CSV's text as written: without it 05/06/2026 is quietly read the American way, as 6 May.
  const wb = XLSX.read(buf, { type: "array", raw: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  // Excel keeps a cell shown as 10% as 0.1; read it as the 10 the user sees.
  for (const c of Object.values(ws) as XLSX.CellObject[]) {
    if (c?.t === "n" && typeof c.w === "string" && c.w.trim().endsWith("%")) c.v = Math.round(Number(c.v) * 1e8) / 1e6;
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);
  return rows.map((r, i) => {
    const byHeader = new Map(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase(), v]));
    const cell = (...headers: string[]) => headers.map((h) => byHeader.get(h.toLowerCase())).find((v) => String(v ?? "").trim() !== "");
    const at = (r as { __rowNum__?: number }).__rowNum__;
    return { row: (at ?? i + 1) + 1, cell, text: (...headers) => String(cell(...headers) ?? "").trim() };
  });
}

const BLANK = new Set(["", "-", "–", "—"]);
const isBlank = (v: unknown) => BLANK.has(String(v ?? "").trim());

/** A number cell, including text like "1,500", "1,85,000", "₹1,500.50" or "10%". Empty → undefined, not a number → null. */
export function readNumber(v: unknown): number | null | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (isBlank(v)) return undefined;
  const s = String(v).trim().replace(/^(-?)\s*(₹|rs\.?|a\$|us\$|c\$|s\$|\$|£|€|aed|inr|aud|usd|gbp|eur|sgd|cad)\s*/i, "$1").replace(/\s*%$/, "");
  // Commas only as thousands separators, so a decimal comma ("1,5") is reported instead of read as 15.
  if (/^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ""));
  return /^-?(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A date cell as YYYY-MM-DD: a real Excel date, 2026-12-25, 25/12/2026 (day first) or 25 Dec 2026. Empty → undefined, not a date → null. */
export function readDate(v: unknown): string | null | undefined {
  if (isBlank(v)) return undefined;
  const iso = (y: number, m: number, d: number) => {
    const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return isISODate(s) ? s : null;
  };
  if (typeof v === "number") {
    // Excel stores dates as a count of days. Below 1990 it's a plain number in the wrong column.
    const p = v >= 32874 ? XLSX.SSF.parse_date_code(v) : null;
    return p ? iso(p.y, p.m, p.d) : null;
  }
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})$/i.exec(s);
  if (m) return iso(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  return null;
}
