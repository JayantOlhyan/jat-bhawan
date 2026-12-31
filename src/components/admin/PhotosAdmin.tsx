"use client";

import { useState } from "react";
import { Field } from "@/components/ui/Field";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { ContentOverride, SitePhoto } from "@/lib/data/types";
import { DeleteButton } from "./parts";
import { ImageUpload, type Uploaded } from "./ImageUpload";

type Captions = { hi: Record<string, string>; en: Record<string, string> };

/** The gallery (/gallery) and the hall page photos: upload, caption, order, show/hide. */
export function PhotosAdmin({ sections, builtInCaptions }: { sections: { id: string; label: string }[]; builtInCaptions: Captions }) {
  const photos = useLiveQuery<SitePhoto[] | null>((r) => r.photos.listAll(), [], ["content"], null);
  const overrides = useLiveQuery<ContentOverride[]>((r) => r.content.listAll(), [], ["content"], []);
  const [filter, setFilter] = useState("");
  const [flash, setFlash] = useState<string | null>(null);

  const caption = (locale: "hi" | "en", id: string) =>
    overrides.find((o) => o.locale === locale && o.key === `Gallery.photos.${id}`)?.value ?? builtInCaptions[locale][id] ?? "";

  if (!photos) return <p className="text-ink-soft">Loading…</p>;
  const shown = photos.filter((p) => !filter || p.section === filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[2rem]">Photos</h1>
        <p className="mt-1 text-ink-soft">The Photos page shows every visible photo by section. Tick &ldquo;Hall page&rdquo; for the ones shown on the hall page. The home, hall, rooms and About pages use some of these photos too: replace one here and it changes there.</p>
      </div>
      {flash && <p role="status" className="rounded-md border border-success bg-success-tint p-3 text-success">{flash}</p>}
      <NewPhoto sections={sections} nextOrder={(photos.at(-1)?.sortOrder ?? 0) + 1} onDone={setFlash} />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="pf" className="field-label">Section</label>
          <select id="pf" className="field" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All ({photos.length})</option>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.label} ({photos.filter((p) => p.section === s.id).length})</option>)}
          </select>
        </div>
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {shown.map((p) => (
          <PhotoCard key={p.id} photo={p} sections={sections} captionHi={caption("hi", p.id)} captionEn={caption("en", p.id)} onDone={setFlash} />
        ))}
      </ul>
    </div>
  );
}

const FOCUS = [["", "Middle"], ["50% 0%", "Top"], ["50% 100%", "Bottom"], ["0% 50%", "Left side"], ["100% 50%", "Right side"]] as const;

function PhotoCard({ photo: p, sections, captionHi, captionEn, onDone }: {
  photo: SitePhoto; sections: { id: string; label: string }[]; captionHi: string; captionEn: string; onDone: (m: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const repos = getRepos();
  const update = (patch: Partial<SitePhoto>) => {
    const { id, ...rest } = { ...p, ...patch };
    return repos.photos.update(id, rest);
  };
  return (
    <li className={`card grid gap-3 p-3 sm:grid-cols-[10rem_1fr] ${p.visible ? "" : "opacity-60"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
      <img src={p.src} alt="" className="aspect-[4/3] w-full rounded object-cover" style={{ objectPosition: p.focus }} loading="lazy" />
      <div className="space-y-2">
        <Field label="Caption (Hindi)">{(f) => <input {...f} lang="hi" className="field" defaultValue={captionHi} onBlur={(e) => e.target.value !== captionHi && repos.content.set("hi", `Gallery.photos.${p.id}`, e.target.value)} />}</Field>
        <Field label="Caption (English)">{(f) => <input {...f} className="field" defaultValue={captionEn} onBlur={(e) => e.target.value !== captionEn && repos.content.set("en", `Gallery.photos.${p.id}`, e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Section">{(f) => <select {...f} className="field" value={p.section} onChange={(e) => update({ section: e.target.value })}>{sections.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>}</Field>
          <Field label="Order">{(f) => <input {...f} type="number" className="field" defaultValue={p.sortOrder} onBlur={(e) => Number(e.target.value) !== p.sortOrder && update({ sortOrder: Number(e.target.value) })} />}</Field>
        </div>
        <Field label="Keep in view when cropped">
          {(f) => (
            <select {...f} className="field" value={p.focus ?? ""} onChange={(e) => update({ focus: e.target.value || undefined })}>
              {FOCUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {p.focus && !FOCUS.some(([v]) => v === p.focus) && <option value={p.focus}>As set now ({p.focus})</option>}
            </select>
          )}
        </Field>
        {replacing && (
          <ImageUpload
            folder="gallery"
            label="New photo (used everywhere this one is)"
            onUploaded={async (u) => {
              await update({ src: u.url, width: u.width, height: u.height, focus: undefined });
              setReplacing(false);
              onDone("Photo replaced everywhere it is used.");
            }}
          />
        )}
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className="btn btn-quiet" onClick={() => setReplacing((r) => !r)}>{replacing ? "Keep this photo" : "Replace photo"}</button>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-maroon" checked={p.visible} onChange={(e) => update({ visible: e.target.checked })} /> Visible</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-maroon" checked={p.onHallPage} onChange={(e) => update({ onHallPage: e.target.checked })} /> Hall page</label>
          <DeleteButton confirm={confirm} setConfirm={setConfirm} onDelete={async () => { await repos.photos.remove(p.id); onDone("Photo removed from the site."); }} />
        </div>
      </div>
    </li>
  );
}

function NewPhoto({ sections, nextOrder, onDone }: { sections: { id: string; label: string }[]; nextOrder: number; onDone: (m: string) => void }) {
  const [up, setUp] = useState<Uploaded | null>(null);
  const [section, setSection] = useState(sections[0]?.id ?? "building");
  const [hi, setHi] = useState("");
  const [en, setEn] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card grid gap-3 p-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!up) return setError("Choose a photo first.");
        if (!hi.trim() || !en.trim()) return setError("Write a short caption in both languages (it is also the description for screen readers).");
        const id = `up-${Date.now().toString(36)}`;
        const repos = getRepos();
        await repos.content.set("hi", `Gallery.photos.${id}`, hi.trim());
        await repos.content.set("en", `Gallery.photos.${id}`, en.trim());
        await repos.photos.create(id, { section, src: up.url, width: up.width, height: up.height, sortOrder: nextOrder, visible: true, onHallPage: false });
        setUp(null); setHi(""); setEn(""); setError(null);
        onDone("Photo added to the Photos page.");
      }}
    >
      <h2 className="font-sans text-xl font-semibold sm:col-span-2">Add a photo</h2>
      <ImageUpload folder="gallery" label="Photo (JPEG, PNG or WebP, any size)" onUploaded={setUp} />
      {/* eslint-disable-next-line @next/next/no-img-element -- upload preview */}
      {up ? <img src={up.url} alt="" className="h-28 rounded object-cover" /> : <span />}
      <Field label="Section">{(f) => <select {...f} className="field" value={section} onChange={(e) => setSection(e.target.value)}>{sections.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>}</Field>
      <span />
      <Field label="Caption (Hindi)" required>{(f) => <input {...f} lang="hi" className="field" value={hi} onChange={(e) => setHi(e.target.value)} />}</Field>
      <Field label="Caption (English)" required>{(f) => <input {...f} className="field" value={en} onChange={(e) => setEn(e.target.value)} />}</Field>
      {error && <p role="alert" className="field-error sm:col-span-2">{error}</p>}
      <button type="submit" className="btn btn-primary sm:col-span-2" disabled={!up}>Add photo</button>
    </form>
  );
}
