"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ICONS } from "@/lib/brand";
import { useLiveQuery } from "@/lib/data/hooks";
import type { PublicDonation } from "@/lib/data/types";
import { relativeTime, type AppLocale } from "@/lib/format";
import { formatINR } from "@/lib/money";
import { storedOrScript } from "@/lib/translit";

const LIMIT = 20;
/** A donation this recent counts as "live"; with none, the strip shows the largest donations instead. */
const LIVE_DAYS = 30;
/** Seconds per card for one loop of the strip, so a short list does not race past. */
const SECONDS_PER_CARD = 5;

const isRecent = (d: PublicDonation, now: number) => now - new Date(d.donatedAt).getTime() < LIVE_DAYS * 86_400_000;

/**
 * The home page's donation strip: a slow, endless right-to-left scroll of
 * donor cards (name, village, amount). Donations from the last 30 days run as
 * "Live donations", newest first, and one that arrives while the page is open
 * joins at the front with a "New" tag. With no recent donations it runs the
 * largest donations so far ("Top donations"). It stops while pointed at or
 * focused, and the Pause button stops it for touch and keyboard users
 * (WCAG 2.2.2). Under reduced motion it is a still row you can scroll.
 */
export function LiveDonations({ initial, top, serverNow }: { initial: PublicDonation[]; top: PublicDonation[]; serverNow: number }) {
  const t = useTranslations("Ticker");
  const tc = useTranslations("Common");
  const th = useTranslations("Home");
  const locale = useLocale() as AppLocale;
  const latest = useLiveQuery((r) => r.donations.latestPublic(LIMIT), [], ["donations"], initial);

  // The clock starts after hydration, so the server HTML and the first browser render agree.
  const [now, setNow] = useState<number | null>(null);
  const [stopped, setStopped] = useState(false);
  const [freshIds, setFreshIds] = useState<string[]>([]);
  const [announce, setAnnounce] = useState("");
  const known = useRef(new Set(initial.map((d) => d.id)));
  // The first fetch after the page loads only catches up with server HTML that may be minutes old.
  const synced = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clock starts after hydration to avoid a mismatch
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const nameOf = (d: PublicDonation) => (d.anonymous ? tc("anonymous") : storedOrScript(d.donorName, d.donorNameEn, locale));

  // A donation that arrives while the page is open: tag it "New" and say it once to screen readers.
  // The first fetched list is a silent catch-up (donations the cached HTML missed are not new arrivals).
  useEffect(() => {
    if (latest === initial) return;
    const fresh = latest.filter((d) => !known.current.has(d.id));
    latest.forEach((d) => known.current.add(d.id));
    if (!synced.current) {
      synced.current = true;
      return;
    }
    if (!fresh.length) return;
    setFreshIds((ids) => [...fresh.map((d) => d.id), ...ids]);
    setAnnounce(
      fresh.map((d) => t("announce", { name: nameOf(d), amount: d.amountPaise === null ? tc("amountHidden") : formatINR(d.amountPaise) })).join(". "),
    );
    // nameOf only depends on locale and messages
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  // Until the browser clock starts, the server's clock decides (same answer in the HTML and the first render).
  const live = useMemo(() => latest.filter((d) => isRecent(d, now ?? serverNow)), [latest, now, serverNow]);
  const mode: "live" | "top" = live.length ? "live" : "top";
  const items = mode === "live" ? live : top;

  if (!items.length) {
    return (
      <section aria-labelledby="ticker-title" className="container-site pt-(--space-xl)">
        <h2 id="ticker-title" className="sr-only">{th("tickerTitle")}</h2>
        <p className="clay p-(--space-lg) text-center text-ink-soft">{t("empty")}</p>
      </section>
    );
  }

  const card = (d: PublicDonation, copy: boolean) => {
    const village = d.donorVillage ? storedOrScript(d.donorVillage, d.donorVillageEn, locale) : "";
    const fresh = !copy && freshIds.includes(d.id);
    return (
      <li key={`${copy ? "b" : "a"}-${d.id}`} className="clay flex w-[20rem] shrink-0 items-center gap-(--space-sm) px-(--space-md) py-(--space-sm)">
        <span className="clay-well flex size-12 shrink-0 items-center justify-center">
          <Image src={ICONS.diya} alt="" width={36} height={36} sizes="36px" className="size-9" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-(--space-xs)">
            <span className="truncate font-semibold text-ink">{nameOf(d)}</span>
            {fresh && <span className="shrink-0 rounded-(--radius-pill) bg-maroon px-(--space-xs) text-xs font-semibold leading-5 text-ivory">{t("new")}</span>}
          </span>
          {village && <span className="block truncate text-sm text-ink-soft">{t("from", { village })}</span>}
          <span className="mt-(--space-3xs) flex items-baseline justify-between gap-(--space-xs)">
            {d.amountPaise === null ? (
              <span className="text-sm font-medium text-muted">{tc("amountHidden")}</span>
            ) : (
              <span className="figure text-lg text-maroon">{formatINR(d.amountPaise)}</span>
            )}
            {mode === "live" && now && (
              <time dateTime={d.donatedAt} className="shrink-0 text-xs text-muted">{relativeTime(locale, d.donatedAt, now)}</time>
            )}
          </span>
        </span>
      </li>
    );
  };

  return (
    <section aria-labelledby="ticker-title" className="pt-(--space-xl)">
      <div className="container-site flex flex-wrap items-center justify-between gap-x-(--space-lg) gap-y-(--space-sm)">
        <div className="flex items-center gap-(--space-sm)">
          {mode === "live" && (
            <span className="inline-flex items-center gap-(--space-2xs) rounded-(--radius-pill) bg-maroon px-(--space-sm) text-sm font-semibold leading-7 text-ivory">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-brass-light" />
              {t("live")}
            </span>
          )}
          <h2 id="ticker-title" className="font-heading text-[length:var(--text-section)] leading-snug">
            {mode === "live" ? th("tickerTitle") : th("tickerTopTitle")}
          </h2>
        </div>
        <div className="flex items-center gap-(--space-md)">
          <button
            type="button"
            onClick={() => setStopped((s) => !s)}
            aria-pressed={stopped}
            className="motion-reduce:hidden inline-flex min-h-11 items-center gap-(--space-2xs) text-sm font-semibold text-ink-soft hover:text-maroon"
          >
            <span aria-hidden="true">{stopped ? "▶" : "❚❚"}</span>
            {stopped ? t("play") : t("pause")}
          </button>
          <Link href="/donors" className="link-ink">{th("viewAllDonors")}</Link>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{announce}</p>

      {/* Two copies side by side; the track moves left by one copy's width and starts over, so the loop has no seam. */}
      <div
        className="marquee mt-(--space-md) overflow-hidden py-(--space-md) motion-reduce:overflow-x-auto"
        data-stopped={stopped || undefined}
        style={{ "--marquee-dur": `${Math.max(30, items.length * SECONDS_PER_CARD)}s` } as React.CSSProperties}
      >
        <div className="marquee-track">
          <ul className="flex shrink-0 gap-(--space-md) pe-(--space-md)" data-testid="ticker" aria-label={mode === "live" ? th("tickerTitle") : th("tickerTopTitle")}>
            {items.map((d) => card(d, false))}
          </ul>
          <ul className="flex shrink-0 gap-(--space-md) pe-(--space-md) motion-reduce:hidden" aria-hidden="true">
            {items.map((d) => card(d, true))}
          </ul>
        </div>
      </div>
      {mode === "top" && <p className="container-site small-print">{th("tickerTopNote")}</p>}
    </section>
  );
}
