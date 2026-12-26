import type { PipelineStage, Project, ProjectStage } from "@/types";

// The CRM pipeline is data (pipeline_stages). These names are the fixed defaults the app reasons about;
// custom stages slot in between them and are grouped by position.
export const STAGE_INQUIRY = "Inquiry";
export const STAGE_CONFIRM_ORDER = "Confirm Order";
/** From this stage on a record counts as done (stages a user adds after it, e.g. After Sales Support, are done too). */
export const STAGE_INSTALL = "Install";
/** Cancelled is a status, not a column — reachable from any stage. */
export const CANCELLED: ProjectStage = "Cancelled";
export const CANCELLED_COLOR = "#EF4444";

/** Colours handed to custom stages in turn. */
export const CUSTOM_STAGE_COLORS = ["#0EA5E9", "#EC4899", "#14B8A6", "#EAB308", "#6366F1", "#84CC16", "#A855F7", "#64748B"];

export function stageColor(stages: PipelineStage[], name: ProjectStage): string {
  if (name === CANCELLED) return CANCELLED_COLOR;
  return stages.find((s) => s.name === name)?.color ?? "#94A3B8";
}

export type StagePhase = "inquiry" | "preSale" | "delivery" | "done" | "cancelled";

/**
 * Where a stage sits in the funnel, by position: Inquiry → pre-sale (before Confirm Order) →
 * delivery (Confirm Order up to just before Install) → done (Install and anything placed after it).
 * If there is no Install stage, the last stage is the done one.
 */
export function stagePhase(stages: PipelineStage[], name: ProjectStage): StagePhase {
  if (name === CANCELLED) return "cancelled";
  const ordered = [...stages].sort((a, b) => a.position - b.position);
  const idx = ordered.findIndex((s) => s.name === name);
  if (idx <= 0) return "inquiry";
  const installIdx = ordered.findIndex((s) => s.name === STAGE_INSTALL);
  if (idx >= (installIdx >= 0 ? installIdx : ordered.length - 1)) return "done";
  const confirmIdx = ordered.findIndex((s) => s.name === STAGE_CONFIRM_ORDER);
  return confirmIdx >= 0 && idx < confirmIdx ? "preSale" : "delivery";
}

/**
 * Stages a record passes through when it moves forward from `from` to `to`: `from` itself and every stage after it,
 * up to (not including) `to`. Empty when moving backwards, to the same stage, or to/from Cancelled.
 */
export function stagesCompletedBy(stages: PipelineStage[], from: ProjectStage, to: ProjectStage): string[] {
  if (from === CANCELLED || to === CANCELLED) return [];
  const ordered = [...stages].sort((a, b) => a.position - b.position).map((s) => s.name);
  const i = ordered.indexOf(from);
  const j = ordered.indexOf(to);
  if (i < 0 || j <= i) return [];
  return ordered.slice(i, j);
}

/** In Confirm Order or later, but the deal was never confirmed, so no stock is reserved for it. */
export function isUnconfirmed(stages: PipelineStage[], p: Pick<Project, "stage" | "confirmedAt">): boolean {
  if (p.confirmedAt) return false;
  const phase = stagePhase(stages, p.stage);
  return phase === "delivery" || phase === "done";
}
