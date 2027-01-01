"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, toISODate, today } from "@/components/ui/calendar";
import { ApiError, errorMessage } from "@/lib/apiSend";
import { refreshDeals } from "@/lib/refreshDeals";
import { useCurrency } from "@/lib/hooks/useCurrency";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useQuoteStore, type QuoteStockChange } from "@/lib/store/useQuoteStore";
import { changedFields, sameValue } from "@/lib/utils/changes";
import type { CurrencyCode } from "@/lib/utils/currency";
import { defaultInstallCharge, hasItems, quoteProblem } from "@/lib/utils/quote";
import { uid } from "@/lib/utils/uid";
import type { Quote, Section } from "@/types";

export type QuoteDraft = Omit<Quote, "id" | "number">;

/** How long after the last change the quote saves itself, and how long to wait before trying again without a connection. */
const AUTOSAVE_MS = 2000;
const RETRY_MS = 10000;

export function emptySection(): Section {
  return { id: uid(), name: "", items: [] };
}

/** New quotes take the creator's Settings currency; local calendar dates so early-morning quotes aren't dated yesterday. */
function emptyQuoteDraft(currency: CurrencyCode): QuoteDraft {
  const now = today();
  return { clientId: null, customerId: null, client: "", date: toISODate(now), validUntil: toISODate(addDays(now, 30)), status: "Draft", currency, installCharge: defaultInstallCharge(currency), sections: [emptySection()] };
}

function toDraft({ id: _id, number: _number, ...rest }: Quote): QuoteDraft {
  return rest;
}

interface Form {
  draft: QuoteDraft;
  /** What the draft started from, or the last saved copy: only what differs is sent, and only if the server still has it. */
  opened: QuoteDraft;
  /** The quote on the server. Null while a new quote hasn't been saved yet. */
  saved: Quote | null;
}

type SaveState =
  | { kind: "idle" | "saving" | "saved" }
  | { kind: "error"; message: string; conflict: boolean; offline: boolean; draft: QuoteDraft };

/**
 * The quote form's data, saving itself a moment after each change. A new quote is saved as a Draft once it has a client
 * and a product. The status never saves by itself, because accepting or rejecting moves stock and notifies people:
 * that is sent only by `save(true)`, from the form's button.
 */
export function useQuoteForm({ open, quote, editing }: { open: boolean; quote: Quote | null; editing: boolean }) {
  const { add, update } = useQuoteStore();
  const myCurrency = useCurrency();
  const [form, setForm] = useState<Form>(() => {
    const draft = quote ? toDraft(quote) : emptyQuoteDraft(myCurrency);
    return { draft, opened: draft, saved: quote };
  });
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  // How the quote was when it was opened, for "Undo changes".
  const [start, setStart] = useState<QuoteDraft>(form.draft);

  // The same data as `form`, readable at once by a save that has just finished waiting for something.
  const latest = useRef(form);
  function apply(next: Partial<Form>) {
    latest.current = { ...latest.current, ...next };
    setForm(latest.current);
  }
  function setDraft(change: (d: QuoteDraft) => QuoteDraft) {
    apply({ draft: change(latest.current.draft) });
  }

  // The copy in the list is kept up to date, so prefer it over the one the form was opened with.
  const known = quote ?? form.saved;
  const live = useQuoteStore((s) => (known ? s.quotes.find((q) => q.id === known.id) ?? known : null));
  const initial = useMemo(() => (live ? toDraft(live) : emptyQuoteDraft(myCurrency)), [live, myCurrency]);
  const session = useRef<number | "new" | null>(null);
  const createFailed = useRef(false);

  // Fills the form when it opens, and again if a newer copy arrives before anything was changed. Typed work is never replaced.
  useEffect(() => {
    if (!open) {
      session.current = null;
      createFailed.current = false;
      if (latest.current.saved) apply({ saved: null });
      return;
    }
    const key = quote?.id ?? "new";
    const { draft, opened } = latest.current;
    if (session.current === key && (!sameValue(draft, opened) || sameValue(initial, opened))) return;
    // Each new quote gets its own section id and today's date, even when the form was opened before without saving.
    const fill = live ? initial : emptyQuoteDraft(myCurrency);
    if (session.current !== key) setState({ kind: "idle" });
    session.current = key;
    apply({ draft: fill, opened: fill, saved: live });
    setStart(fill);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, quote?.id, initial]);

  // The list may have been loaded hours ago: get the latest before the user starts editing.
  useEffect(() => {
    if (open && quote?.id && editing) void refreshDeals();
  }, [open, quote?.id, editing]);

  const { draft, opened, saved } = form;
  const statusChanged = draft.status !== opened.status;
  const unsaved = !sameValue({ ...draft, status: opened.status }, opened);
  // Accepted on a CRM record: its products are already out of stock, so lines are locked until the status changes.
  const stockTaken = useProjectStore((s) => !!saved && s.projects.some((p) => p.quoteId === saved.id && p.confirmedAt && p.stage !== "Cancelled"));

  const changes = saved ? changedFields(opened, draft) : draft;
  // A saved quote outlives its customer: once that customer is deleted only the name is left, and the quote must still save.
  const noClient = !draft.client.trim() || (!saved && !draft.customerId);
  const waitingFor = noClient ? "a client" : !hasItems(draft.sections) ? "a product" : null;
  const problem = waitingFor ? `This quote needs ${waitingFor}` : quoteProblem(changes);
  const conflict = state.kind === "error" && state.conflict;
  // Un-accepting unlocks the lines, but the server refuses line changes until the new status is saved too.
  const needsButton = stockTaken && draft.status !== "Accepted";
  const canAutosave = editing && open && unsaved && !problem && !conflict && !needsButton;

  /** Sends what changed. Without `withStatus` a new quote is created as a Draft and a saved one keeps its status. */
  async function push(withStatus: boolean): Promise<QuoteStockChange | undefined> {
    const at = session.current;
    const { draft } = latest.current;
    let { opened, saved } = latest.current;
    if (!saved && createFailed.current) {
      // The first save may have worked with its reply lost on the way: find that quote rather than make a second one.
      await refreshDeals();
      const ids = new Set(draft.sections.map((s) => s.id));
      const made = useQuoteStore.getState().quotes.find((q) => q.sections.some((s) => ids.has(s.id)));
      if (made) { saved = made; opened = toDraft(made); }
    }
    const sent = { ...draft, status: withStatus ? draft.status : saved ? opened.status : "Draft" as const };
    const changed = saved ? changedFields(opened, sent) : sent;
    if (saved && Object.keys(changed).length === 0) {
      if (session.current === at) apply({ saved, opened });
      return undefined;
    }
    let reply: { quote: Quote; stock?: QuoteStockChange };
    try {
      reply = saved ? await update(saved.id, changed, opened) : await add(sent);
    } catch (err) {
      if (!saved) createFailed.current = true;
      throw err;
    }
    if (session.current !== at) return reply.stock;
    // Take the server's copy, except for fields changed again while it was saving.
    const next = toDraft(reply.quote);
    const now = latest.current.draft;
    const typed = Object.entries(now).filter(([k, v]) => v !== draft[k as keyof QuoteDraft]);
    const status = withStatus ? next.status : now.status;
    apply({ saved: reply.quote, opened: next, draft: { ...next, ...Object.fromEntries(typed), status } });
    return reply.stock;
  }

  // One save at a time, so each starts from what the one before it left.
  const busy = useRef<Promise<void> | null>(null);
  async function save(withStatus = false): Promise<QuoteStockChange | undefined> {
    while (busy.current) await busy.current;
    const at = session.current;
    const tried = latest.current.draft;
    const run = push(withStatus);
    const settled = run.then(() => {}, () => {});
    busy.current = settled;
    setState({ kind: "saving" });
    try {
      const stock = await run;
      if (session.current === at) setState({ kind: "saved" });
      return stock;
    } catch (err) {
      if (session.current === at) {
        setState({ kind: "error", message: errorMessage(err), conflict: err instanceof ApiError && err.conflict, offline: err instanceof ApiError && err.status === 0, draft: tried });
      }
      throw err;
    } finally {
      if (busy.current === settled) busy.current = null;
    }
  }

  useEffect(() => {
    if (!canAutosave || state.kind === "saving") return;
    const failed = state.kind === "error" ? state : null;
    // Refused for a reason that isn't the connection: wait until something is changed.
    if (failed && !failed.offline && failed.draft === draft) return;
    const timer = setTimeout(() => { save().catch(() => {}); }, failed?.offline ? RETRY_MS : AUTOSAVE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAutosave, draft, opened, state]);

  const dirty = editing && open && (unsaved || statusChanged);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    draft, opened, saved, setDraft, save, state, dirty, unsaved, statusChanged, stockTaken, problem, waitingFor, canAutosave, conflict,
    /** True while changes wait that haven't been saved. Reads the newest data, so it is right after an awaited save. */
    hasUnsaved: () => !sameValue(latest.current.draft, latest.current.opened),
    /** Something about the quote differs from when it was opened, saved since or not. */
    changedSinceOpen: !sameValue(draft, start),
    undoAll: () => setDraft(() => start),
  };
}
