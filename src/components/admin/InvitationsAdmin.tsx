"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { Invitation } from "@/lib/data/types";
import { formatDate } from "@/lib/format";
import { PhotoPicker } from "./PhotoPicker";
import { useAction } from "./useAction";

/** IST wall-clock ↔ ISO for the datetime-local input. */
const toLocalInput = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16);
const fromLocalInput = (v: string) => new Date(`${v}:00+05:30`).toISOString();

export function InvitationsAdmin() {
  const invitations = useLiveQuery<Invitation[] | null>((r) => r.content.invitations(), [], ["content"], null);
  const [editing, setEditing] = useState<Invitation | "new" | null>(null);
  if (!invitations) return <p className="text-ink-soft">Loading…</p>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">Digital invitations</h1>
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>New invitation</button>
      </div>
      <p className="text-ink-soft">Each invitation gets its own page (Hindi and English) that people can open and share on WhatsApp. Only published invitations are visible.</p>
      <ul className="space-y-3">
        {invitations.map((i) => (
          <li key={i.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{i.titleEn} <span lang="hi" className="font-normal text-ink-soft">{i.titleHi}</span></p>
              <p className="text-ink-soft">{formatDate("en", i.eventAt, { dateStyle: "medium", timeStyle: "short" })} · {i.isPublished ? "Published" : "Draft"}</p>
              {i.isPublished && <p className="text-[0.9rem]"><a href={`/hi/invite/${i.slug}`} target="_blank" rel="noopener">/hi/invite/{i.slug}</a> · <a href={`/en/invite/${i.slug}`} target="_blank" rel="noopener">/en/invite/{i.slug}</a></p>}
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(i)}>Edit</button>
          </li>
        ))}
      </ul>
      <Modal open={editing !== null} title={editing === "new" ? "New invitation" : "Edit invitation"} onClose={() => setEditing(null)} wide>
        {editing !== null && <InvitationForm inv={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

function InvitationForm({ inv, onDone }: { inv: Invitation | null; onDone: () => void }) {
  const [v, setV] = useState({
    titleEn: inv?.titleEn ?? "", titleHi: inv?.titleHi ?? "", bodyEn: inv?.bodyEn ?? "", bodyHi: inv?.bodyHi ?? "", slug: inv?.slug ?? "",
    eventAt: inv ? toLocalInput(inv.eventAt) : "", venueEn: inv?.venueEn ?? "", venueHi: inv?.venueHi ?? "", mapUrl: inv?.mapUrl ?? "",
    cover: inv?.cover ? [inv.cover] : ([] as string[]), isPublished: inv?.isPublished ?? false,
  });
  const { busy, run, banner } = useAction();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = (v.slug || v.titleEn).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    if (v.mapUrl && !/^https:\/\//.test(v.mapUrl)) return;
    const ok = await run(() => getRepos().content.saveInvitation(inv?.id ?? null, {
      slug, titleEn: v.titleEn.trim(), titleHi: v.titleHi.trim(), bodyEn: v.bodyEn, bodyHi: v.bodyHi, eventAt: fromLocalInput(v.eventAt),
      venueEn: v.venueEn, venueHi: v.venueHi, mapUrl: v.mapUrl || undefined, cover: v.cover[0], isPublished: v.isPublished,
    }));
    if (ok) onDone();
  };
  const input = (k: keyof typeof v, label: string, hi = false, type = "text") => (
    <div><label htmlFor={`inv-${k}`} className="field-label">{label}</label><input id={`inv-${k}`} type={type} lang={hi ? "hi" : undefined} className="field" value={String(v[k])} onChange={set(k)} /></div>
  );
  return (
    <form onSubmit={save} className="space-y-4">
      {banner}
      <div className="grid gap-4 sm:grid-cols-2">
        {input("titleHi", "Title (Hindi) *", true)}
        {input("titleEn", "Title (English) *")}
        <div><label htmlFor="inv-bodyHi" className="field-label">Message (Hindi)</label><textarea id="inv-bodyHi" lang="hi" rows={6} className="field" value={v.bodyHi} onChange={set("bodyHi")} /></div>
        <div><label htmlFor="inv-bodyEn" className="field-label">Message (English)</label><textarea id="inv-bodyEn" rows={6} className="field" value={v.bodyEn} onChange={set("bodyEn")} /></div>
        {input("eventAt", "Date and time (IST) *", false, "datetime-local")}
        {input("slug", "Web address part (e.g. inauguration)")}
        {input("venueHi", "Venue (Hindi)", true)}
        {input("venueEn", "Venue (English)")}
        {input("mapUrl", "Google Maps link (https://…)")}
        <label className="flex items-center gap-2 pt-7"><input type="checkbox" checked={v.isPublished} onChange={(e) => setV((o) => ({ ...o, isPublished: e.target.checked }))} /> Published (visible to anyone with the link)</label>
      </div>
      <div><p className="field-label">Cover photo</p><PhotoPicker value={v.cover} onChange={(cover) => setV((o) => ({ ...o, cover }))} folder="invitations" max={1} /></div>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={busy || !v.titleEn || !v.titleHi || !v.eventAt}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
