"use client";

import { useMemo, useState } from "react";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { ContentOverride } from "@/lib/data/types";

export interface ContentRow {
  key: string;
  hi: string;
  en: string;
}

/** Friendly names for the message groups (page or part of the site). */
const SECTIONS: Record<string, string> = {
  Home: "Home page", About: "About", Hall: "Hall page", Enquiry: "Hall enquiry form", Calendar: "Hall calendar",
  Donate: "Donate page", Payment: "Payment dialog", Success: "Thank-you page", Receipt: "Receipt", Certificate: "Honour certificate", Donors: "Donor wall",
  Ticker: "Live donations ticker", Members: "Members", Committee: "Committee", Gallery: "Photos page and captions",
  Contact: "Contact", Privacy: "Privacy policy", Terms: "Terms", Refund: "Refund policy", Nav: "Menu", Footer: "Footer",
  Banner: "Top banner", Common: "Shared words", Validation: "Form error messages", Meta: "Page titles (search and sharing)",
  Rooms: "Guest rooms page", Booking: "Customer's booking page", Slots: "Hall slot picker", Membership: "Membership form",
  Card: "Member card", Verify: "Verify page", Invite: "Invitation page", QuickBar: "Phone bar at the bottom", News: "News pages",
  NotFound: "Page not found", ErrorPage: "Error page",
};

/**
 * Every piece of text on the public site, in Hindi and English. Saving stores
 * an override in the database; the built-in text stays as the fallback, so
 * "Restore" brings it back. Placeholders like {amount} must be kept as they are.
 */
export function ContentAdmin({ rows }: { rows: ContentRow[] }) {
  const overrides = useLiveQuery<ContentOverride[] | null>((r) => r.content.listAll(), [], ["content"], null);
  const [section, setSection] = useState("Home");
  const [search, setSearch] = useState("");
  const [onlyEdited, setOnlyEdited] = useState(false);

  const byKey = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of overrides ?? []) m.set(`${o.locale}:${o.key}`, o.value);
    return m;
  }, [overrides]);
  const edited = (key: string) => byKey.has(`hi:${key}`) || byKey.has(`en:${key}`);

  const q = search.trim().toLowerCase();
  const shown = rows.filter((r) => {
    if (onlyEdited && !edited(r.key)) return false;
    if (q) return [r.key, r.hi, r.en, byKey.get(`hi:${r.key}`), byKey.get(`en:${r.key}`)].some((t) => t?.toLowerCase().includes(q));
    return r.key.split(".")[0] === section;
  });
  const groups = [...new Set(rows.map((r) => r.key.split(".")[0]))];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[2rem]">Website text</h1>
        <p className="mt-1 max-w-3xl text-ink-soft">
          Change any text on the public site, in Hindi and English. Changes go live within a few seconds. Keep words in curly brackets, like{" "}
          <code>{"{amount}"}</code>, exactly as they are: the site fills them in. Marks like <code>[placeholder]</code> show text the committee still has to send.
        </p>
      </div>
      <div className="card flex flex-wrap items-end gap-3 p-4" role="search">
        <div>
          <label htmlFor="cs" className="field-label">Section</label>
          <select id="cs" className="field" value={section} onChange={(e) => { setSection(e.target.value); setSearch(""); }} disabled={!!q}>
            {groups.map((g) => <option key={g} value={g}>{SECTIONS[g] ?? g}</option>)}
          </select>
        </div>
        <div className="min-w-64 flex-1">
          <label htmlFor="cq" className="field-label">Search all text</label>
          <input id="cq" type="search" className="field" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. capacity, किराया, placeholder" />
        </div>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-maroon" checked={onlyEdited} onChange={(e) => setOnlyEdited(e.target.checked)} /> Only changed text</label>
        <p className="pb-2 text-ink-soft">{shown.length} items</p>
      </div>
      {!overrides ? (
        <p className="text-ink-soft">Loading…</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => (
            <li key={r.key} className="card p-4">
              <p className="mb-2 font-mono text-[0.85rem] text-ink-soft">{r.key}</p>
              <div className="grid gap-4 lg:grid-cols-2">
                <TextCell locale="hi" contentKey={r.key} builtIn={r.hi} current={byKey.get(`hi:${r.key}`)} />
                <TextCell locale="en" contentKey={r.key} builtIn={r.en} current={byKey.get(`en:${r.key}`)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const vars = (s: string) => (s.match(/\{[a-zA-Z0-9_]+[^}]*\}/g) ?? []).map((v) => v.split(/[,}]/)[0]).sort().join("|");

function TextCell({ locale, contentKey, builtIn, current }: { locale: "hi" | "en"; contentKey: string; builtIn: string; current?: string }) {
  const value = current ?? builtIn;
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  // Another admin (or another tab) changed it: follow, unless this field has unsaved edits.
  if (value !== synced) {
    setSynced(value);
    if (draft === synced) setDraft(value);
  }
  const dirty = draft !== value;
  const long = builtIn.length > 80 || builtIn.includes("\n");

  const save = async (text: string) => {
    if (vars(text) !== vars(builtIn)) {
      setState(`Keep the same {…} placeholders as the built-in text: ${vars(builtIn).replace(/\|/g, ", ") || "none"}.`);
      return;
    }
    setState("saving");
    try {
      await getRepos().content.set(locale, contentKey, text === builtIn ? "" : text);
      setState("saved");
    } catch (err) {
      setState(String(err));
    }
  };

  const id = `c-${locale}-${contentKey}`;
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {locale === "hi" ? "Hindi" : "English"} {current !== undefined && <span className="ms-1 rounded bg-warn-tint px-1 text-[0.8rem] text-warn">changed</span>}
      </label>
      {long ? (
        <textarea id={id} lang={locale} rows={Math.min(8, Math.ceil(builtIn.length / 70) + 1)} className="field" value={draft} onChange={(e) => setDraft(e.target.value)} />
      ) : (
        <input id={id} lang={locale} className="field" value={draft} onChange={(e) => setDraft(e.target.value)} />
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary min-h-9 px-3" disabled={!dirty || state === "saving"} onClick={() => save(draft)}>Save</button>
        {current !== undefined && (
          <button type="button" className="btn btn-quiet min-h-9 px-3" onClick={() => { setDraft(builtIn); save(builtIn); }}>Restore built-in</button>
        )}
        {state === "saved" && <span role="status" className="text-success">Saved</span>}
        {state !== "idle" && state !== "saved" && state !== "saving" && <span role="alert" className="text-error">{state}</span>}
      </div>
      {current !== undefined && <p className="mt-1 text-[0.85rem] text-ink-soft">Built-in: {builtIn}</p>}
    </div>
  );
}
