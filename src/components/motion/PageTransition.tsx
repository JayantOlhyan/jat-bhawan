"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/** How long the logo takes to draw itself; the next page is shown only after this. */
const DRAW_MS = 500;
/** The cover lifts this fast once the logo is drawn and the next page is ready. */
const LIFT_MS = 180;
/** If a page never arrives (offline), stop covering the screen and let the browser load it. */
const GIVE_UP_MS = 10_000;

type Phase = "idle" | "drawing" | "lifting";

/**
 * Between pages: an ivory cover on which the logo draws itself in one line (outer ring, inner
 * ring, the letter, then the fill) in 0.5s. The next page loads behind it in the meantime, and the
 * cover lifts only when the drawing is done and that page is ready, so a slow load is never seen
 * half-painted. Taps on in-site links are caught here (capture phase, before next/link), so every
 * link on the site gets it without changes. Skipped for new-tab/modified clicks, downloads, other
 * sites, same-page anchors, /admin, and for anyone who has asked their device for reduced motion.
 */
export function PageTransition() {
  const t = useTranslations("Home");
  const letter = t("titleLine1").slice(0, 1);
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [isPending, startTransition] = useTransition();
  const [drawn, setDrawn] = useState(false);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  // Lift once both are true: the logo has finished drawing and the navigation has committed.
  useEffect(() => {
    if (phase !== "drawing" || !drawn || isPending) return;
    clearTimers(); // drops the give-up timer too
    timers.current.push(
      window.setTimeout(() => setPhase("lifting"), 0),
      window.setTimeout(() => setPhase("idle"), LIFT_MS),
    );
  }, [phase, drawn, isPending]);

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
      setDrawn(false);
      // Dialogs (the phone menu, the photo viewer) sit in the top layer, above any z-index.
      document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d.close());
      setPhase("drawing");

      // Ask for the page now so it loads while the logo draws.
      startTransition(() => router.push(href));
      timers.current.push(
        window.setTimeout(() => setDrawn(true), DRAW_MS),
        window.setTimeout(() => {
          // Never strand the visitor behind the cover.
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

  if (phase === "idle") return null;
  return (
    <div
      data-page-transition={phase}
      aria-hidden="true"
      className={`page-transition fixed inset-0 z-[1000] flex items-center justify-center bg-ivory ${phase === "lifting" ? "page-transition-lift" : ""}`}
    >
      <svg viewBox="0 0 120 120" className="page-transition-logo size-28 sm:size-32" fill="none">
        {/* Outer brass ring, then the maroon disc's edge, each drawn as one line. */}
        <circle className="pt-ring" cx="60" cy="60" r="56" stroke="var(--color-brass)" strokeWidth="3" pathLength="1" />
        <circle className="pt-disc" cx="60" cy="60" r="48" stroke="var(--color-maroon)" strokeWidth="3" pathLength="1" />
        <circle className="pt-fill" cx="60" cy="60" r="48" fill="var(--color-maroon)" />
        <text
          className="pt-letter"
          x="60"
          y="62"
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="var(--font-heading)"
          fontSize="54"
          stroke="var(--color-ivory)"
          strokeWidth="1.2"
        >
          {letter}
        </text>
      </svg>
    </div>
  );
}
