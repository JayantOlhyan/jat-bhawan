"use client";

import { useEffect, useRef } from "react";
import { formatINR } from "@/lib/money";
import { DUR, MQ } from "@/lib/motion";

/** EASE.enter (power3.out) for a plain requestAnimationFrame tween. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A rupee amount (Indian grouping) that counts to its new value when it
 * changes. The server HTML and reduced motion show the final value at once.
 * A tiny frame loop rather than GSAP, so the donate form does not download
 * GSAP just for this.
 */
export function AnimatedAmount({ paise, className = "" }: { paise: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(paise);

  useEffect(() => {
    const el = ref.current;
    const from = shown.current;
    shown.current = paise;
    if (!el || from === paise || !window.matchMedia(MQ.motion).matches) return;
    const start = performance.now();
    const ms = DUR.short * 1000;
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / ms);
      setText(el, formatINR(Math.round((from + (paise - from) * easeOut(t)) / 100) * 100));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      setText(el, formatINR(paise));
    };
  }, [paise]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {formatINR(paise)}
    </span>
  );
}

/** Writes into the existing text node, so React keeps owning it. */
function setText(el: HTMLElement, text: string) {
  if (el.firstChild) el.firstChild.nodeValue = text;
}
