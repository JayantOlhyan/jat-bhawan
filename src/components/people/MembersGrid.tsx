"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useLiveQuery } from "@/lib/data/hooks";
import type { Member, MemberType } from "@/lib/data/types";
import { pick, type AppLocale } from "@/lib/format";
import { Avatar } from "./Avatar";
import { inScript } from "@/lib/translit";

const TYPES: MemberType[] = ["founder", "life", "general", "honorary"];

/**
 * The member list with a search box and a type filter. While a search is answering, the old
 * results stay, dimmed only if the answer takes more than a moment; members a new answer brings
 * back into the list fade in (nothing does on page load, so nothing blinks then).
 */
export function MembersGrid({ initial }: { initial: Member[] }) {
  const t = useTranslations("Members");
  const tc = useTranslations("Common");
  const locale = useLocale() as AppLocale;
  const [search, setSearch] = useState("");
  const [type, setType] = useState<MemberType | "">("");
  // Each answer carries the search it answers, so the list knows when it is out of date.
  const key = JSON.stringify([search, type]);
  const result = useLiveQuery(
    async (r) => ({ for: key, rows: await r.members.listPublic({ search: search || undefined, memberType: type || undefined }) }),
    [search, type],
    ["members"],
    { for: JSON.stringify(["", ""]), rows: initial },
  );
  const shown = result.rows;
  const pending = result.for !== key;
  // Members not in the list shown before this answer: only those fade in.
  const [prevRows, setPrevRows] = useState(shown);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  if (prevRows !== shown) {
    const before = new Set(prevRows.map((m) => m.id));
    setFresh(new Set(shown.filter((m) => !before.has(m.id)).map((m) => m.id)));
    setPrevRows(shown);
  }

  // No members at all (not a search that found none): say so, without a search box.
  const noneYet = !search && !type && shown.length === 0;
  if (noneYet) return <p className="card p-(--space-xl) text-center text-lg text-ink-soft" data-testid="members-empty" data-kind="none">{t("none")}</p>;

  return (
    <>
      <div className="card-raised mb-(--space-lg) grid gap-(--space-md) p-(--space-md) sm:grid-cols-[2fr_1fr] lg:sticky lg:top-[5.5rem] lg:z-(--z-raised)" role="search">
        <div>
          <label htmlFor="msearch" className="field-label">{t("searchLabel")}</label>
          <input id="msearch" type="search" value={search} onChange={(e) => setSearch(e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="mtype" className="field-label">{t("type")}</label>
          <select id="mtype" value={type} onChange={(e) => setType(e.target.value as MemberType | "")} className="field">
            <option value="">{t("allTypes")}</option>
            {TYPES.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}
          </select>
        </div>
      </div>
      <p className="mb-4 text-ink-soft" aria-live="polite">{tc("results", { count: shown.length })}</p>
      {shown.length === 0 ? (
        <p className="card p-(--space-xl) text-center text-lg text-ink-soft" data-testid="members-empty" data-kind="search">{t("empty")}</p>
      ) : (
        <ul
          className={`grid gap-(--space-md) transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3 ${pending ? "opacity-60 delay-150" : ""}`}
          aria-busy={pending}
          data-testid="members"
        >
          {shown.map((m) => {
            const name = inScript(pick(locale, m.nameHi || m.name, m.name), locale);
            const kept = !m.showName;
            return (
              <li key={m.id} className={`card-raised flex gap-(--space-md) p-(--space-md) ${fresh.has(m.id) ? "result-in" : ""}`}>
                <Avatar name={name} photo={m.photo} fallback={kept ? "portrait" : "initials"} />
                <div className="min-w-0">
                  <p className={`text-lg break-words ${kept ? "text-ink-soft" : "font-semibold"}`}>{kept ? t("nameHidden") : name}</p>
                  {m.fatherName && <p className="text-[0.95rem] text-ink-soft break-words">{tc("sonOf", { name: inScript(m.fatherName, locale) })}</p>}
                  {m.gotra && <p className="text-[0.95rem]">{tc("gotra")}: {inScript(m.gotra, locale)}</p>}
                  {m.village && <p className="text-[0.95rem]">{tc("village")}: {inScript(m.village, locale)}</p>}
                  <p className="mt-(--space-2xs) inline-block rounded-(--radius-pill) border border-line bg-sand px-(--space-sm) text-[0.85rem] font-semibold text-maroon">{t(`types.${m.memberType}`)}</p>
                  {m.phone && (
                    <p className="mt-1">
                      <a href={`tel:${m.phone}`} className="inline-flex min-h-11 items-center text-maroon">{m.phone}</a>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
