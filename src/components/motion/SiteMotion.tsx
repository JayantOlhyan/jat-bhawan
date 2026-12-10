"use client";

import { useEffect, useState, type ComponentType } from "react";

/**
 * Page-level motion (see SiteMotionImpl for what it animates). GSAP is a large
 * download and none of it is needed to show or use the page: everything is in
 * the server HTML. So it arrives in its own chunk after hydration, instead of
 * delaying every page's first paint; anything already in view then stays put.
 */
export function SiteMotion() {
  const [Impl, setImpl] = useState<ComponentType | null>(null);
  useEffect(() => {
    let alive = true;
    import("./SiteMotionImpl").then(
      (m) => alive && setImpl(() => m.SiteMotionImpl),
      (err: unknown) => console.error(err),
    );
    return () => {
      alive = false;
    };
  }, []);
  return Impl ? <Impl /> : null;
}
