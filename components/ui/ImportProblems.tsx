import { confirmDialog } from "@/components/ui/ConfirmDialog";
import { plural } from "@/lib/utils/plural";
import type { ImportProblem } from "@/lib/utils/excelSheet";

const SHOWN = 50;

/** Lists what has to be fixed in an Excel file. Nothing has been saved at this point. */
export async function showImportProblems(problems: ImportProblem[]): Promise<void> {
  await confirmDialog({
    title: "Nothing was imported",
    message: `${plural(problems.length, "problem")} in the file. Fix ${problems.length === 1 ? "it" : "them"} in Excel, then import the file again.`,
    details: (
      <ul className="space-y-1.5 text-sm">
        {problems.slice(0, SHOWN).map((p, i) => (
          <li key={i} className="rounded-lg bg-surface-alt px-3 py-2 text-text-primary">
            <span className="text-text-muted">Row {p.row}</span> {p.message}
          </li>
        ))}
        {problems.length > SHOWN && <li className="px-3 text-text-muted">and {problems.length - SHOWN} more</li>}
      </ul>
    ),
    confirmLabel: "OK",
    noCancel: true,
  });
}
