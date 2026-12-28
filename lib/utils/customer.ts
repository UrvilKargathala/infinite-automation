// Customer identity helpers shared by the Add Customer form and the customers API.

/** Display name used everywhere else (quotes, CRM, search): first name + surname. */
export function customerFullName(firstName: string, surname: string): string {
  return [firstName.trim(), surname.trim()].filter(Boolean).join(" ");
}

function letters(s: string): string {
  return s.replace(/[^A-Za-z]/g, "").toUpperCase();
}

/**
 * Customer code base: first two letters of Name + first two of Surname (Rahul Verma → RAVE).
 * With no surname the name supplies all four letters. The API adds a number if the base is taken.
 */
export function customerCodeBase(firstName: string, surname: string): string {
  const a = letters(firstName);
  const b = letters(surname);
  return (b ? a.slice(0, 2) + b.slice(0, 2) : a.slice(0, 4)) || "CUST";
}

/** SR No shown on the form and table — the customer id, zero-padded to four digits. */
export function formatSrNo(id: number): string {
  return String(id).padStart(4, "0");
}

/** Birthday is stored as "YYYY-MM-DD", or "--MM-DD" when the year isn't known (ISO 8601). */
export function joinBirthday(day: string, month: string, year: string): string {
  if (!day || !month) return "";
  return `${year || "-"}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`.replace(/^-(?=-)/, "-");
}

export function splitBirthday(b: string): { day: string; month: string; year: string } {
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(b ?? "");
  if (!m) return { day: "", month: "", year: "" };
  return { day: String(Number(m[3])), month: String(Number(m[2])), year: m[1] === "-" ? "" : m[1] };
}

/** One-line site address from a customer's address fields: "12 Test St, Melbourne, VIC 3000". */
export function customerSiteAddress(c: { address: string; city: string; state: string; postcode: string }): string {
  const region = [c.state, c.postcode].filter(Boolean).join(" ");
  return [c.address, c.city, region].map((p) => p.trim()).filter(Boolean).join(", ");
}

/** Phone: digits and the usual separators, at least 6 digits (two numbers split by "/" are fine). Empty is allowed. */
export function phoneError(phone: string): string | null {
  const p = phone.trim();
  if (!p) return null;
  return /^[\d\s+()./,-]+$/.test(p) && p.replace(/\D/g, "").length >= 6 ? null : "Enter a valid phone number";
}

export function emailError(email: string): string | null {
  const e = email.trim();
  return !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? null : "Enter a valid email, like name@email.com";
}

/** Checks the phone and email that are new or changed, so an older customer with a bad one can still be edited. */
export function contactErrors(next: { phone?: string; email?: string }, saved?: { phone: string; email: string } | null): { phone: string | null; email: string | null } {
  const phone = next.phone ?? "";
  const email = next.email ?? "";
  return {
    phone: phone.trim() === (saved?.phone ?? "").trim() ? null : phoneError(phone),
    email: email.trim() === (saved?.email ?? "").trim() ? null : emailError(email),
  };
}
