// Saving only what changed. A form keeps the record as it was opened, sends just the fields that differ plus the
// values they had (`base`), and the server refuses if someone else has moved one of those values in the meantime.

/** JSON with sorted keys; a missing value and null count as the same. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const entries = Object.entries(v).filter(([, x]) => x !== undefined && x !== null).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

export function sameValue(a: unknown, b: unknown): boolean {
  return a === b || stable(a) === stable(b);
}

/** The fields of `after` that differ from `before`. */
export function changedFields<T extends object>(before: T, after: Partial<T>): Partial<T> {
  return Object.fromEntries(
    Object.entries(after).filter(([k, v]) => v !== undefined && !sameValue(before[k as keyof T], v)),
  ) as Partial<T>;
}

/** The same fields as `patch`, with the values they have on `record`. */
export function baseOf<T extends object>(record: T, patch: Partial<T>): Partial<T> {
  return Object.fromEntries(Object.keys(patch).map((k) => [k, record[k as keyof T] ?? null])) as Partial<T>;
}

/**
 * True when someone else changed the record since the form was opened: a value in `base` is no longer the saved one.
 * A field already saved with the value being sent doesn't count, so retrying after a dropped connection works.
 */
export function changedByOthers(base: object, current: object, patch: object): boolean {
  const now = current as Record<string, unknown>;
  const next = patch as Record<string, unknown>;
  return Object.entries(base).some(([k, v]) => !sameValue(v, now[k]) && !(k in next && sameValue(next[k], now[k])));
}

/** Refusal for a page opened before saves carried `base`: it would write its whole old copy back. */
export const OLD_PAGE_MESSAGE = "This page is out of date. Reload it and try again.";

export function changedByOthersMessage(what: string): string {
  return `Someone else changed this ${what} while you had it open, so your changes weren't saved. Close it and open it again to see the latest version.`;
}
