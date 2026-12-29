"use client";

import type { useQuoteForm } from "@/lib/hooks/useQuoteForm";

/** The line under the quote form's title: whether what you see is saved, and what is needed when it isn't. */
export function QuoteSaveStatus({ form, saveLabel }: { form: ReturnType<typeof useQuoteForm>; saveLabel: string }) {
  const { state, saved, unsaved, statusChanged, draft, problem, waitingFor } = form;
  const { text, bad = false } = ((): { text: string; bad?: boolean } => {
    if (state.kind === "saving") return { text: "Saving…" };
    if (state.kind === "error" && state.conflict) return { text: state.message, bad: true };
    if (saved && problem && (unsaved || statusChanged)) return { text: `Not saved. ${problem}`, bad: true };
    if (unsaved && state.kind === "error" && state.offline) return { text: "Not saved. Trying again every few seconds.", bad: true };
    if (unsaved && state.kind === "error" && state.draft === draft) return { text: `Not saved. ${state.message}`, bad: true };
    if (statusChanged) return { text: `Press ${saveLabel} to change the status to ${draft.status}` };
    if (!saved && waitingFor) return { text: `Saves by itself as a draft once you add ${waitingFor}` };
    if (!saved && problem) return { text: `Not saved. ${problem}`, bad: true };
    if (unsaved) return { text: "Saving in a moment…" };
    return { text: state.kind === "saved" ? "All changes saved" : "Changes save by themselves" };
  })();
  return <p role="status" className={`mt-0.5 text-xs ${bad ? "text-danger" : "text-text-muted"}`}>{text}</p>;
}
