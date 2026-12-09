"use client";

import { flushSync } from "react-dom";
import { MQ } from "./motion";

/**
 * Runs `update` (which may set React state) inside a same-document view transition: elements
 * with the same view-transition-name before and after travel from their old box to the new
 * one, and the rest of the page cross-fades. React commits inside the callback (flushSync),
 * so the browser snapshots the finished DOM. Without browser support, or when the visitor has
 * asked for reduced motion, `update` simply runs. Resolves when the transition is over.
 *
 * `settle` runs after the update and before the snapshot (a new photo decoding, say); the page
 * holds still while it runs, so keep it short (see settleImage).
 */
export function viewTransition(update: () => void, settle?: () => Promise<unknown>): Promise<void> {
  if (typeof document === "undefined" || !("startViewTransition" in document) || window.matchMedia(MQ.reduce).matches) {
    update();
    return Promise.resolve();
  }
  const vt = document.startViewTransition(async () => {
    flushSync(update);
    await settle?.();
  });
  // A newer transition (a fast second click) skips this one; that is not an error.
  return vt.finished.catch(() => undefined);
}

/** Sets (or, with null, clears) the view-transition-name of an element, if there is one. */
export function nameFor(el: Element | null | undefined, name: string | null) {
  if (el instanceof HTMLElement) el.style.viewTransitionName = name ?? "";
}

/** True when any part of the element is on screen: only then is it worth flying to. */
export function onScreen(el: Element | null | undefined): el is Element {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
}

/**
 * Waits until the image has decoded, but never longer than `capMs`: past that the move starts
 * anyway and the photo appears when it arrives, rather than the tap feeling ignored.
 */
export function settleImage(img: HTMLImageElement | null | undefined, capMs = 250): Promise<unknown> {
  if (!img || img.complete) return Promise.resolve();
  return Promise.race([img.decode().catch(() => undefined), new Promise((r) => setTimeout(r, capMs))]);
}
