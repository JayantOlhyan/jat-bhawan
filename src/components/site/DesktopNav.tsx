"use client";

import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { MQ } from "@/lib/motion";
import { NAV_ITEMS } from "./nav-items";

/** Makes the browser take in a class change now, so the next one starts from it. */
function flushStyle(el: Element) {
  return getComputedStyle(el, "::after").transform;
}

/**
 * The sections, desktop. The current one is maroon with a brass bar under it (.nav-link in
 * globals.css); going from one section to another, the bar slides from the old link to the
 * new one. Hover or keyboard focus grows a fainter bar under any other link.
 */
export function DesktopNav() {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const list = useRef<HTMLUListElement>(null);
  const lastActive = useRef<string | null>(null);

  // After the new page's links are in place, before they are painted.
  useLayoutEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const now = ul.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
    const before = lastActive.current ? ul.querySelector<HTMLAnchorElement>(`a[data-nav="${lastActive.current}"]`) : null;
    lastActive.current = now?.dataset.nav ?? null;
    if (!now || !before || now === before || !window.matchMedia(MQ.motion).matches) return;
    const from = before.getBoundingClientRect();
    const to = now.getBoundingClientRect();
    if (!from.width || !to.width) return; // one of them is hidden at this width
    // Both bars change at once (the old one does not shrink away; the new one does not grow).
    before.classList.add("nav-still");
    now.classList.add("nav-still");
    flushStyle(before);
    flushStyle(now);
    before.classList.remove("nav-still");
    now.classList.remove("nav-still");
    // Then the new bar starts where the old one was, at its width, and slides home.
    now.style.setProperty("--from-x", `${from.left - to.left}px`);
    now.style.setProperty("--from-s", String(from.width / to.width));
    now.classList.remove("nav-slide");
    flushStyle(now);
    now.classList.add("nav-slide");
    const end = (e: AnimationEvent) => {
      if (e.animationName !== "nav-slide") return;
      now.classList.remove("nav-slide");
      now.removeEventListener("animationend", end);
    };
    now.addEventListener("animationend", end);
  }, [pathname]);

  return (
    <nav aria-label={t("mainNav")}>
      <ul ref={list} className="flex items-center justify-center gap-(--space-sm) min-[90rem]:gap-(--space-lg)">
        {NAV_ITEMS.slice(1).map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <li key={item.href} className={"xlOnly" in item ? "hidden xl:list-item" : undefined}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-nav={item.key}
                className={`nav-link inline-flex min-h-11 items-center whitespace-nowrap font-medium no-underline hover:text-maroon ${active ? "text-maroon" : "text-ink-soft"}`}
              >
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
