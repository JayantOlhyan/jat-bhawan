"use client";

import { useMemo, useState } from "react";
import en from "../../../messages/en.json";
import hi from "../../../messages/hi.json";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { PageContent } from "@/lib/data/types";
import { useAction } from "./useAction";

type Tree = { [k: string]: unknown };
const flatten = (t: Tree, prefix = ""): [string, string][] =>
  Object.entries(t).flatMap(([k, v]): [string, string][] =>
    typeof v === "string" ? [[`${prefix}${k}`, v]] : v && typeof v === "object" && !Array.isArray(v) ? flatten(v as Tree, `${prefix}${k}.`) : []);

/** Placeholders like {name} must survive an edit, or the page would show a broken sentence. */
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).sort().join(",");

// Technical / structural strings that should not be edited from here.
const HIDDEN = /^(Meta\.seo\.|Validation\.|Calendar\.(days|months)|Common\.(loading|close)$)/;

const SECTIONS: Record<string, string> = {
  Home: "Home page", Hall: "Hall page", Rooms: "Rooms page", Membership: "Membership page", Donate: "Donate page", Donors: "Donor wall",
  Members: "Members page", Committee: "Committee page", About: "About page", Contact: "Contact page", Footer: "Footer", Nav: "Menu",
  Privacy: "Privacy policy", Terms: "Terms of use", Refund: "Refund policy", Booking: "Booking messages", Enquiry: "Hall enquiry form",
};

export function ContentAdmin() {
  const overrides = useLiveQuery<PageContent[] | null>((r) => r.content.all(), [], ["content"], null);
  const [search, setSearch] = useState("");
  const [section, setSection] = useState("Home");
  const enFlat = useMemo(() => new Map(flatten(en as unknown as Tree)), []);
  const hiFlat = useMemo(() => new Map(flatten(hi as unknown as Tree)), []);
  const keys = useMemo(() => [...enFlat.keys()].filter((k) => !HIDDEN.test(k)), [enFlat]);
  const sections = useMemo(() => [...new Set(keys.map((k) => k.split(".")[0]))].sort((a, b) => (SECTIONS[a] ? 0 : 1) - (SECTIONS[b] ? 0 : 1) || a.localeCompare(b)), [keys]);

  if (!overrides) return <p className="text-ink-soft">Loading…</p>;
  const byKey = new Map(overrides.map((o) => [o.key, o]));
  const q = search.trim().toLowerCase();
  const shown = keys.filter((k) =>
    q ? [k, enFlat.get(k), hiFlat.get(k), byKey.get(k)?.bodyEn, byKey.get(k)?.bodyHi].some((s) => s?.toLowerCase().includes(q)) : k.startsWith(`${section}.`),
  ).slice(0, 200);

  return (
    <div className="space-y-6">
      <h1 className="text-[2rem]">Website text</h1>
      <p className="text-ink-soft">Change any wording on the public site, in Hindi and English. Leave a box empty to go back to the original text. Changes show on the site within a minute.</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <label htmlFor="cs" className="field-label">Search all text</label>
          <input id="cs" type="search" className="field" placeholder="e.g. weddings, office hours, दान" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {!q && (
          <div>
            <label htmlFor="csec" className="field-label">Page / section</label>
            <select id="csec" className="field" value={section} onChange={(e) => setSection(e.target.value)}>
              {sections.map((s) => <option key={s} value={s}>{SECTIONS[s] ?? s}</option>)}
            </select>
          </div>
        )}
      </div>
      <ul className="space-y-3">
        {shown.map((k) => <ContentRow key={k} k={k} en={enFlat.get(k) ?? ""} hi={hiFlat.get(k) ?? ""} override={byKey.get(k)} />)}
      </ul>
      {shown.length === 200 && <p className="text-ink-soft">Showing the first 200 matches. Narrow the search.</p>}
    </div>
  );
}

function ContentRow({ k, en: enText, hi: hiText, override }: { k: string; en: string; hi: string; override?: PageContent }) {
  const [vEn, setEn] = useState(override?.bodyEn ?? "");
  const [vHi, setHi] = useState(override?.bodyHi ?? "");
  const { busy, run, banner } = useAction();
  const dirty = vEn !== (override?.bodyEn ?? "") || vHi !== (override?.bodyHi ?? "");
  const want = placeholders(enText);
  const bad = (vEn && placeholders(vEn) !== want) || (vHi && placeholders(vHi) !== placeholders(hiText));
  const long = enText.length > 80;
  return (
    <li className="card space-y-2 p-4">
      <p className="text-[0.8rem] text-ink-soft"><code>{k}</code>{(override?.bodyEn || override?.bodyHi) && <span className="ml-2 rounded bg-warn-tint px-1 text-warn">edited</span>}</p>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label htmlFor={`${k}-hi`} className="field-label">Hindi <span className="font-normal text-ink-soft">(original: <span lang="hi">{hiText}</span>)</span></label>
          {long ? <textarea id={`${k}-hi`} lang="hi" rows={3} className="field" value={vHi} placeholder={hiText} onChange={(e) => setHi(e.target.value)} />
            : <input id={`${k}-hi`} lang="hi" className="field" value={vHi} placeholder={hiText} onChange={(e) => setHi(e.target.value)} />}
        </div>
        <div>
          <label htmlFor={`${k}-en`} className="field-label">English <span className="font-normal text-ink-soft">(original: {enText})</span></label>
          {long ? <textarea id={`${k}-en`} rows={3} className="field" value={vEn} placeholder={enText} onChange={(e) => setEn(e.target.value)} />
            : <input id={`${k}-en`} className="field" value={vEn} placeholder={enText} onChange={(e) => setEn(e.target.value)} />}
        </div>
      </div>
      {want && <p className="text-[0.85rem] text-ink-soft">Keep these words in curly brackets exactly as they are: {want.split(",").map((p) => `{${p}}`).join(" ")}</p>}
      {bad && <p role="alert" className="text-error">The {"{…}"} words don&apos;t match the original. Fix them before saving.</p>}
      {banner}
      {dirty && <button type="button" className="btn btn-primary min-h-10" disabled={busy || !!bad} onClick={() => run(() => getRepos().content.set(k, vHi.trim(), vEn.trim()), "Saved.")}>{busy ? "Saving…" : "Save"}</button>}
    </li>
  );
}
