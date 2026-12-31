"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { LineIcon } from "@/components/ui/LineIcon";
import type { CommitteePost } from "@/lib/data/types";
import { pick, whatsappLink, type AppLocale } from "@/lib/format";
import { indianE164 } from "@/lib/real";
import { inScript } from "@/lib/translit";
import { nameFor, onScreen, viewTransition } from "@/lib/view-transition";
import { Avatar } from "./Avatar";

/**
 * The committee as cards (the first three large, the rest below). Each card opens
 * the person's profile: photo, post, name in both scripts and how to reach
 * them. /committee#<id> opens that profile directly (the home page links so).
 * The list comes from Admin → Committee; someone whose name is not shown goes by the post. A tapped card opens into
 * the profile and closes back into it (a view transition: the card box and the
 * photo travel); elsewhere, or without support, the profile just appears.
 */
export function CommitteeList({ list }: { list: readonly CommitteePost[] }) {
  const t = useTranslations("Committee");
  const tc = useTranslations("Common");
  const locale = useLocale() as AppLocale;
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<CommitteePost | null>(null);
  const [lead, rest] = [list.slice(0, 3), list.slice(3)];

  /** `card` is the tapped card: the profile grows out of it. */
  const show = useCallback((c: CommitteePost, card?: Element | null) => {
    history.replaceState(null, "", `#${c.id}`);
    const d = ref.current;
    if (!d || d.open || !card) {
      setOpen(c);
      if (d && !d.open) d.showModal();
      return;
    }
    tagCard(card, true);
    void viewTransition(() => {
      tagCard(card, false);
      setOpen(c);
      d.showModal();
    });
  }, []);
  // Every way out (✕, Esc, backdrop) comes through here and takes #<id> back out of the address.
  // The profile shrinks back into its card when that card is on screen.
  const close = () => {
    const d = ref.current;
    const card = open ? document.querySelector(`[data-profile-card="${open.id}"]`) : null;
    const shut = () => {
      d?.close();
      history.replaceState(null, "", window.location.pathname + window.location.search);
    };
    if (!d?.open || !onScreen(card)) return shut();
    void viewTransition(() => {
      shut();
      tagCard(card, true);
    }).then(() => tagCard(card, false));
  };

  // Open a profile named in the address (#<id>), now and when the hash changes.
  useEffect(() => {
    const fromHash = () => {
      const c = list.find((x) => `#${x.id}` === window.location.hash);
      if (c) show(c);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [list, show]);

  const nameOf = (c: CommitteePost) => inScript(pick(locale, c.nameHi || c.name, c.name), locale);

  // Clay cards: the three office-bearers stand upright (portrait over name) from 768px; the rest sit in rows.
  const card = (c: CommitteePost, big: boolean) => {
    const shownName = nameOf(c);
    const name = shownName || pick(locale, c.postHi, c.postEn);
    return (
      <li key={c.id} data-lift data-profile-card={c.id} className={`clay ${big ? "clay-deep" : ""}`}>
        <button
          type="button"
          onClick={(e) => show(c, e.currentTarget.closest("[data-profile-card]"))}
          aria-haspopup="dialog"
          aria-label={t("openProfile", { name })}
          className={`press flex w-full cursor-pointer items-center gap-(--space-md) rounded-[inherit] p-(--space-md) text-left [--press-scale:0.98] ${
            big ? "md:flex-col md:gap-(--space-sm) md:px-(--space-lg) md:pt-(--space-xl) md:pb-(--space-lg) md:text-center" : ""
          }`}
        >
          <span data-profile-photo className="clay-well flex shrink-0 rounded-full p-1.5">
            <Avatar name={name} photo={c.photo} size={big ? "lg" : "md"} fallback="portrait" />
          </span>
          <span className={`min-w-0 ${big ? "md:flex md:flex-col md:items-center" : ""}`}>
            <span className="inline-block rounded-(--radius-pill) bg-maroon/[0.08] px-(--space-xs) py-px text-sm font-semibold text-maroon">{pick(locale, c.postHi, c.postEn)}</span>
            {shownName && <span className={`mt-1 block ${big ? "text-xl" : "text-lg"} font-semibold break-words`}>{shownName}</span>}
            {c.fatherName && <span className="block text-[0.95rem] text-ink-soft break-words">{tc("sonOf", { name: inScript(c.fatherName, locale) })}</span>}
            {c.termLabel && <span className="block text-[0.95rem] text-muted">{t("term", { term: c.termLabel })}</span>}
            <span className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-maroon">
              {t("viewProfile")}<span aria-hidden="true">→</span>
            </span>
          </span>
        </button>
      </li>
    );
  };

  const openPost = open ? pick(locale, open.postHi, open.postEn) : "";
  const name = open ? nameOf(open) || openPost : "";
  const other = open ? (locale === "hi" ? open.name : open.nameHi) : undefined;
  const tel = open?.phonePublic ? indianE164(open.phone) : undefined;

  if (!list.length) return <p className="card p-(--space-xl) text-center text-lg text-ink-soft">{t("none")}</p>;

  return (
    <div className="space-y-(--space-lg)" data-testid="committee">
      <ul data-rise className="grid gap-(--space-lg) md:grid-cols-3">{lead.map((c) => card(c, true))}</ul>
      <ul data-rise className="grid gap-(--space-lg) sm:grid-cols-2 lg:grid-cols-3">{rest.map((c) => card(c, false))}</ul>

      <dialog
        ref={ref}
        aria-labelledby="profile-name"
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        onCancel={(e) => { e.preventDefault(); close(); }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] rounded-(--radius-clay) border-0 bg-ivory p-0 text-ink shadow-xl backdrop:bg-ink/50"
        style={{ viewTransitionName: "profile-card" }}
        data-testid="committee-profile"
      >
        {open && (
          <div className="relative">
            <button type="button" onClick={close} aria-label={tc("close")} className="absolute top-2 right-2 z-10 flex size-11 items-center justify-center rounded-full bg-ivory/90 text-ink ring-1 ring-line hover:bg-sand">
              <LineIcon name="close" className="size-5" />
            </button>
            <div className="flex justify-center bg-[linear-gradient(160deg,#fff9ef,#ead6b4)] px-(--space-lg) pt-(--space-xl) pb-(--space-lg)">
              <span className="clay-well flex rounded-full p-2" style={{ viewTransitionName: "profile-photo" }}>
                {open.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local committee photos of unknown size
                  <img src={open.photo} alt={t("photoOf", { name })} className="size-48 rounded-full object-cover ring-2 ring-brass" />
                ) : (
                  <Avatar name={name} size="xl" fallback="portrait" />
                )}
              </span>
            </div>
            <div className="space-y-(--space-md) p-(--space-lg) text-center">
              <div>
                {name !== openPost && <p className="text-sm font-semibold text-maroon">{openPost}</p>}
                <h2 id="profile-name" className="mt-1 text-[1.7rem] leading-tight">{name}</h2>
                {other && other !== name && <p className="mt-1 text-ink-soft" lang={locale === "hi" ? "en" : "hi"}>{other}</p>}
                {open.fatherName && <p className="mt-1 text-ink-soft">{tc("sonOf", { name: inScript(open.fatherName, locale) })}</p>}
                {open.termLabel && <p className="mt-1 text-ink-soft">{t("term", { term: open.termLabel })}</p>}
                <p className="mt-2 text-sm text-muted">{t("org")}</p>
              </div>
              {tel ? (
                <div className="space-y-3">
                  <p className="text-xl font-semibold tabular-nums">{open.phone}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <a href={`tel:${tel}`} className="btn btn-primary inline-flex items-center justify-center gap-2">
                      <LineIcon name="phone" className="size-5" />{t("call")}
                    </a>
                    <a href={whatsappLink("", open.phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline inline-flex items-center justify-center gap-2">
                      <LineIcon name="chat" className="size-5" />WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <p className="rounded-(--radius-card) border border-line bg-sand p-3 text-ink-soft">{t("noPhone")}</p>
              )}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

/** Names a card (and its photo) for the view transition, or clears the names again. */
function tagCard(card: Element, on: boolean) {
  nameFor(card, on ? "profile-card" : null);
  nameFor(card.querySelector("[data-profile-photo]"), on ? "profile-photo" : null);
}
