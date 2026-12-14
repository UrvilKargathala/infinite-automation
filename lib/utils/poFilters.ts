import type { VendorPO } from "@/types";

/** An issued PO still not fully received after this many days is flagged. */
export const LATE_DAYS = 14;
export type POFilter = "open" | "all" | VendorPO["status"];
export const FILTERS: [POFilter, string][] = [
  ["open", "Open"], ["all", "All"], ["Draft", "Draft"], ["Issued", "Issued"],
  ["Partially Received", "Part received"], ["Received", "Received"], ["Cancelled", "Cancelled"],
];
export const isOpen = (po: VendorPO) => po.status === "Draft" || po.status === "Issued" || po.status === "Partially Received";
export const matches = (po: VendorPO, f: POFilter) => f === "all" || (f === "open" ? isOpen(po) : po.status === f);
export function waitingDays(po: VendorPO): number | null {
  if (!(po.status === "Issued" || po.status === "Partially Received") || !po.issuedAt) return null;
  return Math.floor((Date.now() - new Date(po.issuedAt).getTime()) / 86_400_000);
}

