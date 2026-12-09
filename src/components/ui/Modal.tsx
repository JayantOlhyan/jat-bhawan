"use client";

import { useEffect, useRef } from "react";

/**
 * Native <dialog> modal (focus trap, Esc, inert background). Every way out (✕, Esc) calls
 * onClose and the dialog closes when `open` turns false, so the owner decides how it leaves.
 */
export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
  closeLabel = "Close",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  /** Accessible name of the ✕ button, in the page's language. */
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Only when the browser closed it by itself (a repeated Esc); our own close has open === false.
      onClose={() => {
        if (open) onClose();
      }}
      className={`m-auto max-h-[90dvh] overflow-y-auto rounded-(--radius-card) border border-brass bg-surface p-0 text-ink `}
      style={{ width: `min(${wide ? "44rem" : "30rem"}, calc(100vw - 2rem))` }}
    >
      <div className="flex items-center justify-between border-b border-line bg-sand px-5 py-3">
        <h2 className="font-sans text-lg font-medium">{title}</h2>
        <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={onClose} aria-label={closeLabel}>
          ✕
        </button>
      </div>
      <div className="p-5">{open && children}</div>
    </dialog>
  );
}
