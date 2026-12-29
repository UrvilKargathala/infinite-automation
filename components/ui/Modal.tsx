"use client";

import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { confirmDiscard } from "./ConfirmDialog";
import { FormTouchedContext } from "./formTouched";
import { IconButton } from "./IconButton";

/**
 * Escape, a click outside and the X ask "Discard changes?" once something in the form has been changed, so a stray
 * click never throws away typed work. The form's own Cancel button and a successful save close straight away.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  maxWidth = "max-w-2xl",
  dirty = false,
  savesItself = false,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
  /** For changes made with buttons (adding a line, dragging a section), which the Modal can't see by itself. */
  dirty?: boolean;
  /** The form saves as the user types, so typing alone doesn't count as unsaved: `onClose` deals with what's left. */
  savesItself?: boolean;
}) {
  const touched = useRef(false);
  const markTouched = useCallback(() => { touched.current = true; }, []);
  useEffect(() => { touched.current = false; }, [open]);

  const requestClose = useCallback(async () => {
    if ((dirty || (touched.current && !savesItself)) && !(await confirmDiscard())) return;
    onClose();
  }, [dirty, savesItself, onClose]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") requestClose();
    }
    if (open) document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, requestClose]);

  if (!open) return null;

  // Portal to <body>: a blurred/transformed ancestor (e.g. a backdrop-blur card) would otherwise trap position:fixed.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm"
      onClick={requestClose}
    >
      <div
        className={`bg-white rounded-t-2xl sm:rounded-2xl shadow-modal w-full ${maxWidth} max-h-[90vh] sm:max-h-[85vh] flex flex-col mx-0 sm:mx-4`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-border flex items-center justify-between">
          <h2 className="text-base sm:text-lg text-text-primary">{title}</h2>
          <IconButton icon={X} ariaLabel="Close" onClick={requestClose} />
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1" onChange={markTouched}>
          <FormTouchedContext.Provider value={markTouched}>{children}</FormTouchedContext.Provider>
        </div>
        {footer && (
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-border flex flex-wrap items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
