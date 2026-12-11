"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, type CSSProperties } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { NAV_ITEMS } from "./nav-items";

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * Full-height menu sheet for phones and tablets, on the native <dialog> (focus trap and Esc for free). Donate comes first.
 * Opening animates in CSS (.menu-sheet); closing by button, backdrop or Esc plays a short exit first, unless the
 * visitor asked for reduced motion. A route change closes it at once.
 */
export function MobileMenu() {
  const t = useTranslations("Nav");
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  const closeAnimated = useCallback(() => {
    const dialog = ref.current;
    if (!dialog?.open || dialog.dataset.closing !== undefined) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return;
    }
    dialog.dataset.closing = "";
    const done = () => {
      clearTimeout(fallback);
      dialog.removeEventListener("animationend", onEnd);
      delete dialog.dataset.closing;
      dialog.close();
    };
    const onEnd = (e: AnimationEvent) => {
      if (e.target === dialog && e.animationName === "menu-out") done();
    };
    const fallback = setTimeout(done, 300);
    dialog.addEventListener("animationend", onEnd);
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    delete dialog.dataset.closing;
    dialog.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        className="press inline-flex size-11 items-center justify-center rounded-full border border-line bg-surface text-maroon lg:hidden [--press-scale:0.94]"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        <span className="sr-only">{t("menu")}</span>
      </button>
      <dialog
        ref={ref}
        aria-label={t("menu")}
        className="menu-sheet m-0 h-dvh max-h-none w-full max-w-none bg-ivory p-0 text-ink"
        onClick={(e) => {
          if (e.target === ref.current) closeAnimated();
        }}
        onCancel={(e) => {
          e.preventDefault();
          closeAnimated();
        }}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-(--space-sm) border-b border-line px-(--gutter) py-(--space-sm)">
            <Link href="/donate" className="menu-rise btn btn-primary flex-1 text-lg" style={rise(0)}>
              {t("donate")}
            </Link>
            <button type="button" className="menu-rise btn btn-quiet min-h-11" style={rise(0)} onClick={closeAnimated}>
              {t("close")}
            </button>
          </div>
          <nav aria-label={t("mainNav")} className="flex-1 overflow-y-auto px-(--gutter) py-(--space-xs)">
            <ul className="divide-y divide-line">
              {NAV_ITEMS.map((item, i) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <li key={item.href} className="menu-rise" style={rise(i + 1)}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-16 items-center font-heading text-[1.6rem] no-underline ${active ? "text-maroon" : "text-ink"}`}
                    >
                      {t(item.key)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="menu-rise border-t border-line px-(--gutter) py-(--space-md)" style={rise(NAV_ITEMS.length + 1)}>
            <LanguageSwitcher className="text-lg" />
          </div>
        </div>
      </dialog>
    </>
  );
}
