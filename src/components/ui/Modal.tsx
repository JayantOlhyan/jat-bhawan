"use client";

import { memo, useEffect, useRef, useState } from "react";
import { MQ } from "@/lib/motion";

/**
 * While the dialog plays its exit, it keeps showing what it showed while open: the owner has
 * usually cleared its state by then, and a form vanishing mid-fade would make the box jump.
 */
const Frozen = memo(
  function Frozen({ children }: { children: React.ReactNode; open: boolean; kept: boolean }) {
    return children;
  },
  // Skip re-rendering only while closing: not open, but not yet closed either.
  (_prev, next) => !next.open && next.kept,
);

/**
 * Native <dialog> modal (focus trap, Esc, inert background). Every way out (✕, Esc) calls
 * onClose and the dialog closes when `open` turns false, so the owner decides how it leaves.
 * It grows in from 97% as it fades in, and fades out in 0.15 s before it closes (.modal in
 * globals.css), unless the visitor asked for reduced motion. `animated={false}` leaves that to
 * the owner (the photo viewer, whose photo flies in from its thumbnail instead).
 */
export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
  closeLabel = "Close",
  animated = true,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  /** Accessible name of the ✕ button, in the page's language. */
  closeLabel?: string;
  animated?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Children stay mounted until the dialog has really closed (after its exit), then unmount,
  // so a form opened again starts fresh.
  const [kept, setKept] = useState(open);
  if (open && !kept) setKept(true);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      delete d.dataset.closing;
      if (!d.open) d.showModal();
      return;
    }
    if (!d.open) return;
    if (!animated || window.matchMedia(MQ.reduce).matches) {
      d.close();
      return;
    }
    d.dataset.closing = "";
    const done = () => {
      delete d.dataset.closing;
      d.close();
    };
    const onEnd = (e: AnimationEvent) => {
      if (e.target === d && e.animationName === "modal-out") done();
    };
    const fallback = window.setTimeout(done, 250);
    d.addEventListener("animationend", onEnd);
    return () => {
      window.clearTimeout(fallback);
      d.removeEventListener("animationend", onEnd);
    };
  }, [open, animated]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Fires whenever it has closed. Only when the browser closed it by itself (a repeated
      // Esc) is `open` still true; our own close comes after open turned false.
      onClose={() => {
        setKept(false);
        if (open) onClose();
      }}
      className={`${animated ? "modal " : ""}m-auto max-h-[90dvh] overflow-y-auto rounded-(--radius-card) border border-brass bg-surface p-0 text-ink`}
      style={{ width: `min(${wide ? "44rem" : "30rem"}, calc(100vw - 2rem))` }}
    >
      <Frozen open={open} kept={kept}>
        <div className="flex items-center justify-between border-b border-line bg-sand px-5 py-3">
          <h2 className="font-sans text-lg font-medium">{title}</h2>
          <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={onClose} aria-label={closeLabel}>
            ✕
          </button>
        </div>
        <div className="p-5">{(open || kept) && children}</div>
      </Frozen>
    </dialog>
  );
}
