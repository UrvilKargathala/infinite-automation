import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { isUnconfirmed, stagesCompletedBy } from "@/lib/utils/pipeline";
import type { PipelineStage, Project, ProjectStage } from "@/types";

/**
 * Before a CRM record moves forward, ask whether the stage(s) it leaves behind are done — every one of them by name
 * when it skips ahead (e.g. Inquiry → Confirm Order asks about Inquiry and Quote). Moving back needs no check.
 * Also warns when the record lands in Confirm Order or later without the deal being confirmed (no stock reserved).
 */
export async function confirmStageMove(stages: PipelineStage[], project: Project, to: ProjectStage): Promise<boolean> {
  const { stage: from, customerName: name } = project;
  const done = stagesCompletedBy(stages, from, to);
  if (done.length === 0) return true;
  const one = done.length === 1;
  const warning = isUnconfirmed(stages, { stage: to, confirmedAt: project.confirmedAt })
    ? `\n\nThis deal isn't confirmed, so no stock is reserved. ${project.quoteId ? "Open the card's details and press Confirm to reserve it." : "Link a quote in the card's details, then press Confirm to reserve it."}`
    : "";
  return confirmDialog({
    title: one ? `Is ${done[0]} completed?` : `Are these ${done.length} stages completed?`,
    message: (one
      ? `${name} will move from ${from} to ${to}.`
      : `${name} will move from ${from} to ${to}, which marks all of these as done:\n${done.map((s) => `✓ ${s}`).join("\n")}`) + warning,
    confirmLabel: one ? "Yes, completed" : "Yes, all done",
    cancelLabel: "Not yet",
  });
}
