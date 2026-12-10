"use client";

import { useEffect, useState, type ComponentType } from "react";

/**
 * Motion for the home hero (see HeroMotionImpl). The hero is complete in the
 * server HTML, so GSAP and SplitText load in their own chunk after hydration
 * rather than on the page's critical path. The intro still plays when that is
 * early enough (earlyEnoughForIntro); otherwise the hero simply stays as it is.
 */
export function HeroMotion() {
  const [Impl, setImpl] = useState<ComponentType | null>(null);
  useEffect(() => {
    let alive = true;
    import("./HeroMotionImpl").then(
      (m) => alive && setImpl(() => m.HeroMotionImpl),
      (err: unknown) => console.error(err),
    );
    return () => {
      alive = false;
    };
  }, []);
  return Impl ? <Impl /> : null;
}
