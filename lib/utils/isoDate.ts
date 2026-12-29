/** The calendar year right now in a time zone. The server's own clock is UTC, so on 1 January it is hours behind India. */
export function yearIn(timeZone: string, at: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric" }).format(at));
}

/** True for a real calendar date written YYYY-MM-DD (not 2026-02-31). */
export function isISODate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
