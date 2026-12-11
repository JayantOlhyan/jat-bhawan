"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { LineIcon } from "@/components/ui/LineIcon";
import { MQ } from "@/lib/motion";

/** Without script, phones get the form inline (the sheet cannot open) and no Filters button. */
const NO_SCRIPT_CSS = "#donor-filters{display:block!important}[data-filters-opener]{display:none!important}";

/**
 * Holds the donor-wall filter form. Desktop: a sticky bar. Phones: hidden
 * behind a "Filters" button that opens it as a bottom sheet. The server HTML
 * already has the phone layout (button, form tucked away), so nothing below
 * jumps when the page hydrates. Without script the form shows inline at every
 * width. On phones the sheet slides up from the bottom over a fading scrim, and
 * slides back down before it closes (.filter-sheet in globals.css).
 */
export function FilterSheet({ children, active = 0 }: { children: React.ReactNode; active?: number }) {
  const t = useTranslations("Donors");
  const [open, setOpen] = useState(false);
  /** Sliding down: still open, until its exit ends (or 300 ms, whichever comes first). */
  const [closing, setClosing] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const fallback = useRef<number | undefined>(undefined);

  const finish = useCallback(() => {
    window.clearTimeout(fallback.current);
    setClosing(false);
    setOpen(false);
  }, []);

  const close = useCallback(
    (refocus = false) => {
      if (refocus) opener.current?.focus();
      if (window.matchMedia(MQ.reduce).matches) return finish();
      setClosing(true);
      window.clearTimeout(fallback.current);
      fallback.current = window.setTimeout(finish, 300);
    },
    [finish],
  );

  useEffect(() => () => window.clearTimeout(fallback.current), []);

  useEffect(() => {
    if (!open) return;
    sheet.current?.querySelector<HTMLElement>("input, select, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  const sheetCls = open
    ? `filter-sheet ${closing ? "filter-sheet-closing " : ""}max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-(--z-modal) max-lg:max-h-[85dvh] max-lg:overflow-y-auto max-lg:rounded-t-[20px] max-lg:border-t max-lg:border-brass max-lg:bg-ivory max-lg:p-(--gutter) max-lg:shadow-(--shadow-raised)`
    : "max-lg:hidden";

  return (
    <div className="mb-(--space-xl) lg:sticky lg:top-[5.5rem] lg:z-(--z-raised)">
      <noscript>
        <style>{NO_SCRIPT_CSS}</style>
      </noscript>
      <button
        ref={opener}
        type="button"
        data-filters-opener
        className="btn btn-quiet lg:hidden"
        aria-expanded={open}
        aria-controls="donor-filters"
        onClick={() => {
          window.clearTimeout(fallback.current);
          setClosing(false);
          setOpen(true);
        }}
      >
        <LineIcon name="filter" className="size-5 text-maroon" />
        {t("filters")}
        {active > 0 && <span className="rounded-(--radius-pill) bg-maroon px-(--space-xs) text-sm text-ivory">{active}</span>}
      </button>
      {open && (
        <div
          aria-hidden="true"
          className={`filter-scrim ${closing ? "filter-scrim-closing " : ""}fixed inset-0 z-[350] bg-scrim lg:hidden`}
          onClick={() => close()}
        />
      )}
      <div
        ref={sheet}
        id="donor-filters"
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={t("filters")}
        className={sheetCls}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget && e.animationName === "sheet-down") finish();
        }}
      >
        {open && (
          <div className="mb-(--space-md) flex items-center justify-between lg:hidden">
            <p className="font-heading text-xl text-maroon">{t("filters")}</p>
            <button type="button" className="press inline-flex size-11 items-center justify-center rounded-full border border-line" onClick={() => close(true)}>
              <LineIcon name="close" className="size-5" />
              <span className="sr-only">{t("filtersClose")}</span>
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
