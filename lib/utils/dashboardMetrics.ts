import type { Quote, Customer, CustomerSegment, Complaint, PipelineStage, Project } from "@/types";
import { CANCELLED, isUnconfirmed, stagePhase } from "@/lib/utils/pipeline";
import { calcQuoteTotal } from "@/lib/utils/quote";

export function inMonth(dateStr: string, month: number, year: number): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  return d.getMonth() === month && d.getFullYear() === year;
}

export function daysUntil(dateStr: string): number {
  const ms = new Date(dateStr).getTime() - new Date().setHours(0, 0, 0, 0);
  return Math.round(ms / 86400000);
}

/** % change from `prev` to `cur`, null when there's nothing to compare against. */
export function pctChange(cur: number, prev: number): number | null {
  if (prev === 0) return cur === 0 ? null : 100;
  return ((cur - prev) / prev) * 100;
}

/** This month vs last month, for a "3 this month · 1 last month" trend chip. */
export interface MonthTrend { cur: number; prev: number }

function monthBounds() {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return { m: now.getMonth(), y: now.getFullYear(), pm: prev.getMonth(), py: prev.getFullYear() };
}

function trend<T>(items: T[], date: (x: T) => string | null | undefined): MonthTrend {
  const { m, y, pm, py } = monthBounds();
  return {
    cur: items.filter((x) => inMonth(date(x) ?? "", m, y)).length,
    prev: items.filter((x) => inMonth(date(x) ?? "", pm, py)).length,
  };
}

/** Headline numbers for the dashboard cards: complaints, CRM records, quotes, installs. */
export function computeHeadline(projects: Project[], quotes: Quote[], complaints: Complaint[], stages: PipelineStage[]) {
  const live = projects.filter((p) => p.stage !== CANCELLED);
  const installed = projects.filter((p) => stagePhase(stages, p.stage) === "done");
  return {
    pendingComplaints: complaints.filter((c) => c.status === "Pending").length,
    complaintsRaised: trend(complaints, (c) => c.createdAt),
    activeRecords: live.length,
    recordsCreated: trend(live, (p) => p.createdAt),
    activeQuotes: quotes.filter((q) => q.status === "Draft" || q.status === "Sent").length,
    quotesCreated: trend(quotes, (q) => q.date),
    installed: trend(installed, (p) => p.lastStageChange),
  };
}

/** Last 6 months (oldest first) of quote counts, accepted revenue and open (Draft/Sent) pipeline value. */
export function computeMonthlySeries(quotes: Quote[]) {
  const now = new Date();
  const months = Array.from({ length: 6 }).map((_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return { month: d.toLocaleString("en-US", { month: "short" }), m: d.getMonth(), y: d.getFullYear() };
  });
  return months.map(({ month, m, y }) => {
    const inThisMonth = quotes.filter((q) => inMonth(q.date, m, y));
    const revenue = inThisMonth
      .filter((q) => q.status === "Accepted")
      .reduce((s, q) => s + calcQuoteTotal(q).grandTotal, 0);
    const pipeline = inThisMonth
      .filter((q) => q.status === "Draft" || q.status === "Sent")
      .reduce((s, q) => s + calcQuoteTotal(q).grandTotal, 0);
    return { month, quotes: inThisMonth.length, revenue, pipeline };
  });
}

/** Accepted-quote revenue grouped by the linked customer's segment. Quotes with no linked customer are excluded. */
export function computeRevenueBySegment(quotes: Quote[], customers: Customer[]): { segment: CustomerSegment; revenue: number }[] {
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const bySegment = new Map<CustomerSegment, number>();
  quotes
    .filter((q) => q.status === "Accepted" && q.customerId != null)
    .forEach((q) => {
      const customer = customerById.get(q.customerId!);
      if (!customer) return;
      const revenue = calcQuoteTotal(q).grandTotal;
      bySegment.set(customer.segment, (bySegment.get(customer.segment) ?? 0) + revenue);
    });
  return Array.from(bySegment.entries())
    .map(([segment, revenue]) => ({ segment, revenue }))
    .sort((a, b) => b.revenue - a.revenue);
}

/** Customers ranked by accepted-quote revenue. Customers with zero revenue are excluded. */
export function computeTopCustomers(quotes: Quote[], customers: Customer[], limit = 5) {
  const revenueByCustomer = new Map<number, number>();
  quotes
    .filter((q) => q.status === "Accepted" && q.customerId != null)
    .forEach((q) => {
      revenueByCustomer.set(q.customerId!, (revenueByCustomer.get(q.customerId!) ?? 0) + calcQuoteTotal(q).grandTotal);
    });
  return customers
    .map((c) => ({ customer: c, revenue: revenueByCustomer.get(c.id) ?? 0 }))
    .filter((c) => c.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

/** Customers with no linked CRM record or quote at all. */
export function countInactiveCustomers(customers: Customer[], projects: { customerId: number | null }[], quotes: Quote[]): number {
  const linked = new Set<number>();
  projects.forEach((p) => p.customerId != null && linked.add(p.customerId));
  quotes.forEach((q) => q.customerId != null && linked.add(q.customerId));
  return customers.filter((c) => !linked.has(c.id)).length;
}

const DAY = 86400000;
const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / DAY));

export const FOLLOW_UP_MIN_DAYS = 7;
/** From this many idle days a follow-up is shown in red. */
export const FOLLOW_UP_RED_DAYS = 30;

/** Days since a live, not-yet-installed record last changed stage; null for installed or cancelled records. */
export function projectIdleDays(p: Project, stages: PipelineStage[]): number | null {
  if (p.stage === CANCELLED || stagePhase(stages, p.stage) === "done") return null;
  return daysSince(p.lastStageChange || p.createdAt);
}

/** Is this record due a follow-up (idle FOLLOW_UP_MIN_DAYS or more)? */
export function needsFollowUp(p: Project, stages: PipelineStage[]): boolean {
  return (projectIdleDays(p, stages) ?? 0) >= FOLLOW_UP_MIN_DAYS;
}
export const FOLLOW_UP_BUCKETS = [
  { label: "7–30d", min: 7, max: 30 },
  { label: "30–60d", min: 30, max: 60 },
  { label: "60–90d", min: 60, max: 90 },
  { label: "90d+", min: 90, max: Infinity },
] as const;

export interface FollowUp { project: Project; idleDays: number; value: number | null }

/**
 * Live CRM records not yet installed whose stage hasn't moved for FOLLOW_UP_MIN_DAYS or more, stalest first.
 * `value` is the linked quote's grand total, only when that quote is in `currency` (never mixed).
 */
export function computeFollowUps(projects: Project[], quotes: Quote[], stages: PipelineStage[], currency: string) {
  const quoteById = new Map(quotes.map((q) => [q.id, q]));
  const items: FollowUp[] = projects
    .filter((p) => p.stage !== CANCELLED && stagePhase(stages, p.stage) !== "done")
    .map((p) => {
      const q = p.quoteId ? quoteById.get(p.quoteId) : undefined;
      const value = q && (q.currency ?? "INR") === currency ? calcQuoteTotal(q).grandTotal : null;
      return { project: p, idleDays: daysSince(p.lastStageChange || p.createdAt), value };
    })
    .filter((f) => f.idleDays >= FOLLOW_UP_MIN_DAYS)
    .sort((a, b) => b.idleDays - a.idleDays);
  const buckets = FOLLOW_UP_BUCKETS.map((b) => ({ ...b, count: items.filter((f) => f.idleDays >= b.min && f.idleDays < b.max).length }));
  const stuckValue = items.reduce((s, f) => s + (f.value ?? 0), 0);
  return { items, buckets, stuckValue };
}

/** Share of all CRM records (cancelled included) that reached Confirm Order or beyond. */
export function computeConversion(projects: Project[], stages: PipelineStage[]) {
  const converted = projects.filter((p) => {
    const ph = stagePhase(stages, p.stage);
    return p.confirmedAt != null || ph === "delivery" || ph === "done";
  }).length;
  const presale = projects.filter((p) => {
    const ph = stagePhase(stages, p.stage);
    return p.confirmedAt == null && (ph === "inquiry" || ph === "preSale");
  }).length;
  const total = projects.length;
  const unconfirmed = projects.filter((p) => isUnconfirmed(stages, p)).length;
  return { converted, presale, unconfirmed, total, rate: total ? (converted / total) * 100 : 0 };
}
