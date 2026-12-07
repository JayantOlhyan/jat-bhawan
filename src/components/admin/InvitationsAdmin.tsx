"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { ImageUpload } from "./ImageUpload";
import { DeleteButton } from "./MembersAdmin";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { Invitation } from "@/lib/data/types";
import { formatDate } from "@/lib/format";
import { fromIstInput, isInviteSlug, slugify, toIstInput } from "@/lib/invitations";

/**
 * Digital invitations. The office writes every word in both languages;
 * nothing is public until "Published" is ticked.
 */
export function InvitationsAdmin() {
  const list = useLiveQuery<Invitation[] | null>((r) => r.invitations.list(), [], ["content"], null);
  const [editing, setEditing] = useState<Invitation | "new" | null>(null);
  if (!list) return <p className="text-ink-soft">Loading…</p>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">Invitations</h1>
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>New invitation</button>
      </div>
      <p className="max-w-prose text-ink-soft">
        Each invitation gets its own page in Hindi and English that people can open and share on WhatsApp.
        Only published invitations can be opened; drafts are visible here only.
      </p>
      {list.length === 0 ? (
        <p className="card p-4 text-ink-soft">No invitations yet.</p>
      ) : (
        <ul className="space-y-3">
          {list.map((i) => (
            <li key={i.id} data-slug={i.slug} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">{i.titleEn} <span lang="hi" className="font-normal text-ink-soft">{i.titleHi}</span></p>
                <p className="text-ink-soft">
                  {formatDate("en", i.eventAt, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })} ·{" "}
                  <span className={i.isPublished ? "font-semibold text-success" : ""}>{i.isPublished ? "Published" : "Draft"}</span>
                </p>
                <p className="text-[0.9rem] break-all">/hi/invite/{i.slug}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {i.isPublished && <CopyLink slug={i.slug} />}
                {i.isPublished && <a className="btn btn-quiet" href={`/hi/invite/${i.slug}`} target="_blank" rel="noopener">Open</a>}
                <button type="button" className="btn btn-quiet" onClick={() => setEditing(i)}>Edit</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={editing !== null} title={editing === "new" ? "New invitation" : "Edit invitation"} onClose={() => setEditing(null)} wide>
        {editing !== null && <InvitationForm inv={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

function CopyLink({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={async () => {
        await navigator.clipboard.writeText(`${location.origin}/hi/invite/${slug}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

function InvitationForm({ inv, onDone }: { inv: Invitation | null; onDone: () => void }) {
  const [v, setV] = useState({
    titleHi: inv?.titleHi ?? "", titleEn: inv?.titleEn ?? "", bodyHi: inv?.bodyHi ?? "", bodyEn: inv?.bodyEn ?? "",
    slug: inv?.slug ?? "", eventAt: inv ? toIstInput(inv.eventAt) : "", venueHi: inv?.venueHi ?? "", venueEn: inv?.venueEn ?? "",
    mapUrl: inv?.mapUrl ?? "", cover: inv?.cover ?? "", isPublished: inv?.isPublished ?? false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const slug = v.slug.trim() || slugify(v.titleEn);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!v.titleHi.trim() || !v.titleEn.trim() || !v.eventAt) return setError("Both titles and the date and time are required.");
    if (!isInviteSlug(slug)) return setError("Web address part: 3–60 small English letters, digits and hyphens, e.g. bhawan-inauguration.");
    if (v.mapUrl.trim() && !/^https:\/\/\S+$/.test(v.mapUrl.trim())) return setError("The map link must start with https://");
    setBusy(true);
    try {
      await getRepos().invitations.save(inv?.id ?? null, {
        slug, titleHi: v.titleHi, titleEn: v.titleEn, bodyHi: v.bodyHi, bodyEn: v.bodyEn, eventAt: fromIstInput(v.eventAt),
        venueHi: v.venueHi, venueEn: v.venueEn, mapUrl: v.mapUrl, cover: v.cover, isPublished: v.isPublished,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const input = (k: keyof typeof v, label: string, opts: { hi?: boolean; type?: string; hint?: string } = {}) => (
    <div>
      <label htmlFor={`inv-${k}`} className="field-label">{label}</label>
      <input id={`inv-${k}`} type={opts.type ?? "text"} lang={opts.hi ? "hi" : undefined} className="field" value={String(v[k])} onChange={set(k)} placeholder={opts.hint} />
    </div>
  );
  const area = (k: "bodyHi" | "bodyEn", label: string, hi = false) => (
    <div>
      <label htmlFor={`inv-${k}`} className="field-label">{label}</label>
      <textarea id={`inv-${k}`} lang={hi ? "hi" : undefined} rows={7} maxLength={4000} className="field" value={v[k]} onChange={set(k)} />
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {input("titleHi", "Title (Hindi) *", { hi: true })}
        {input("titleEn", "Title (English) *")}
        {area("bodyHi", "Message (Hindi)", true)}
        {area("bodyEn", "Message (English)")}
        {input("eventAt", "Date and time (IST) *", { type: "datetime-local" })}
        <div>
          <label htmlFor="inv-slug" className="field-label">Web address part</label>
          <input id="inv-slug" className="field" value={v.slug} onChange={set("slug")} placeholder={slugify(v.titleEn) || "e.g. bhawan-inauguration"} />
          <p className="mt-1 text-[0.9rem] text-ink-soft break-all">/hi/invite/{slug || "…"}</p>
        </div>
        {input("venueHi", "Venue (Hindi)", { hi: true })}
        {input("venueEn", "Venue (English)")}
        {input("mapUrl", "Google Maps link", { type: "url", hint: "https://maps.app.goo.gl/…" })}
        <label className="flex min-h-11 items-center gap-2 sm:pt-7">
          <input type="checkbox" className="size-5 accent-maroon" checked={v.isPublished} onChange={(e) => setV((o) => ({ ...o, isPublished: e.target.checked }))} />
          Published (anyone with the link can open it)
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {v.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded photo
          <img src={v.cover} alt="" className="h-20 w-32 shrink-0 rounded object-cover ring-1 ring-brass" />
        ) : (
          <span className="flex h-20 w-32 shrink-0 items-center justify-center rounded bg-sand text-[0.85rem] text-ink-soft">No cover photo</span>
        )}
        <div className="flex-1">
          <ImageUpload folder="invitations" label="Cover photo (optional, landscape works best)" onUploaded={(u) => setV((o) => ({ ...o, cover: u.url }))} />
        </div>
        {v.cover && <button type="button" className="btn btn-quiet" onClick={() => setV((o) => ({ ...o, cover: "" }))}>Remove photo</button>}
      </div>
      {error && <p role="alert" className="field-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
        {inv && <DeleteButton confirm={confirmDelete} setConfirm={setConfirmDelete} onDelete={async () => { await getRepos().invitations.remove(inv.id); onDone(); }} />}
      </div>
    </form>
  );
}
