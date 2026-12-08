import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { stagesCompletedBy } from "@/lib/utils/pipeline";
import type { PipelineStage, ProjectStage } from "@/types";

/**
 * Before a CRM record moves forward, ask whether the stage(s) it leaves behind are done — every one of them by name
 * when it skips ahead (e.g. Inquiry → Confirm Order asks about Inquiry and Quote). Moving back needs no check.
 */
export async function confirmStageMove(stages: PipelineStage[], from: ProjectStage, to: ProjectStage, name: string): Promise<boolean> {
  const done = stagesCompletedBy(stages, from, to);
  if (done.length === 0) return true;
  const one = done.length === 1;
  return confirmDialog({
    title: one ? `Is ${done[0]} completed?` : `Are these ${done.length} stages completed?`,
    message: one
      ? `${name} will move from ${from} to ${to}.`
      : `${name} will move from ${from} to ${to}, which marks all of these as done:\n${done.map((s) => `✓ ${s}`).join("\n")}`,
    confirmLabel: one ? "Yes, completed" : "Yes, all done",
    cancelLabel: "Not yet",
  });
}
