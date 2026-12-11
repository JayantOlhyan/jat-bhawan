"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EMBLEM_SRC } from "@/components/site/SiteLogo";

/** Most pages are prefetched and arrive at once; the cover appears only if one is still loading after this. */
const SHOW_AFTER_MS = 150;
/** Once shown, the cover stays at least this long (the emblem's turn), so it never just flashes. */
const MIN_SHOW_MS = 300;
/** The cover lifts this fast once the next page is ready. */
const LIFT_MS = 160;
/** If a page never arrives (offline), stop covering the screen and let the browser load it. */
const GIVE_UP_MS = 10_000;

/** waiting: the next page is loading but the cover is not shown yet. */
type Phase = "idle" | "waiting" | "drawing" | "lifting";

/**
 * Between pages. A tap on an in-site link asks for the page at once; if it is ready within
 * 150 ms (the usual case, as links prefetch) it simply appears, with SiteMotion's short fade.
 * Only a slower page gets the ivory cover, on which the emblem's gear turns into place (the
 * header already loaded the same SVG, so it is in the cache); the cover lifts as soon as the
 * page is ready and the emblem has had its 0.3 s, so a slow load is never seen half-painted.
 * "Ready" is the address bar changing: the router writes the new URL in the same commit that
 * puts the new page on screen (a transition's isPending can end sooner, so it is not used).
 * Taps on in-site links are caught here (capture phase, before next/link), so every link on
 * the site gets it without changes. Skipped for new-tab/modified clicks, downloads, other
 * sites, same-page anchors, /admin, and for anyone who has asked for reduced motion.
 */
export function PageTransition() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  /** The next page is on screen. */
  const [arrived, setArrived] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const timers = useRef<number[]>([]);
  const frame = useRef(0);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    cancelAnimationFrame(frame.current);
  };

  useEffect(() => {
    if (!arrived || (phase !== "waiting" && phase !== "drawing")) return;
    if (phase === "waiting") {
      // Arrived before the cover was due: never show it.
      clearTimers();
      timers.current.push(window.setTimeout(() => setPhase("idle"), 0));
    } else if (drawn) {
      clearTimers(); // drops the give-up timer too
      timers.current.push(
        window.setTimeout(() => setPhase("lifting"), 0),
        window.setTimeout(() => setPhase("idle"), LIFT_MS),
      );
    }
  }, [phase, drawn, arrived]);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.hasAttribute("download") || a.dataset.noTransition !== undefined) return;
      if (a.target && a.target !== "_self") return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api")) return;
      // Same page (only the #hash differs, or nothing at all): let the browser scroll.
      if (url.pathname === location.pathname && url.search === location.search) return;
      if (reduce.matches) return;

      e.preventDefault();
      e.stopPropagation();
      const href = url.pathname + url.search + url.hash;

      clearTimers();
      setArrived(false);
      setDrawn(false);
      setPhase("waiting");
      router.push(href);
      // Watch the address bar, once a frame, for the new page.
      const from = location.pathname + location.search;
      const watch = () => {
        if (location.pathname + location.search !== from) setArrived(true);
        else frame.current = requestAnimationFrame(watch);
      };
      frame.current = requestAnimationFrame(watch);

      timers.current.push(
        window.setTimeout(() => {
          // Still loading: cover it. Dialogs (the phone menu, the photo viewer) sit in the top layer, above any z-index.
          document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d.close());
          setPhase((p) => (p === "waiting" ? "drawing" : p));
        }, SHOW_AFTER_MS),
        window.setTimeout(() => setDrawn(true), SHOW_AFTER_MS + MIN_SHOW_MS),
        window.setTimeout(() => {
          // Never strand the visitor behind the cover.
          cancelAnimationFrame(frame.current);
          setPhase("idle");
          if (location.pathname + location.search !== url.pathname + url.search) location.assign(href);
        }, GIVE_UP_MS),
      );
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimers();
    };
  }, [router]);

  if (phase === "idle" || phase === "waiting") return null;
  return (
    <div
      data-page-transition={phase}
      aria-hidden="true"
      className={`page-transition fixed inset-0 z-[1000] flex items-center justify-center bg-ivory ${phase === "lifting" ? "page-transition-lift" : ""}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the cached header emblem, shown at once */}
      <img src={EMBLEM_SRC.black} alt="" className="page-transition-logo size-28 sm:size-32" />
    </div>
  );
}
