"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { NewsPost } from "@/lib/data/types";
import { formatDay } from "@/lib/format";
import { istDateKey } from "@/lib/fy";
import { isInviteSlug, slugify } from "@/lib/invitations";
import { MAX_NEWS_PHOTOS, type NewsKind } from "@/lib/news";
import { ImageUpload } from "./ImageUpload";
import { DeleteButton, QuickToggle } from "./parts";

const KIND: Record<NewsKind, string> = { news: "News", article: "Article" };

/** News and articles for /news and the home page. One language is enough; nothing is public until it is published. */
export function NewsAdmin() {
  const list = useLiveQuery<NewsPost[] | null>((r) => r.news.list(), [], ["content"], null);
  const asked = useSearchParams().get("new");
  const [editing, setEditing] = useState<NewsPost | NewsKind | null>(asked === "article" ? "article" : asked ? "news" : null);
  if (!list) return <p className="text-ink-soft">Loading…</p>;
  const post = editing && typeof editing === "object" ? editing : null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">News and articles</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => setEditing("news")}>Add news</button>
          <button type="button" className="btn btn-outline" onClick={() => setEditing("article")}>Add article</button>
        </div>
      </div>
      <p className="max-w-prose text-ink-soft">
        Published posts are on the News page, and the three newest are on the home page. Write in Hindi, English or both: a page in the other language shows what there is.
      </p>
      {list.length === 0 ? (
        <p className="card p-4 text-ink-soft">Nothing here yet.</p>
      ) : (
        <ul className="space-y-3">
          {list.map((n) => (
            <li key={n.id} data-slug={n.slug} className="card flex flex-wrap items-center gap-3 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
              {n.cover && <img src={n.cover} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded object-cover ring-1 ring-line" />}
              <div className="min-w-52 flex-1">
                <p className="font-semibold break-words">{n.titleEn || <span lang="hi">{n.titleHi}</span>} {n.titleEn && n.titleHi && <span lang="hi" className="font-normal text-ink-soft">{n.titleHi}</span>}</p>
                <p className="text-ink-soft">
                  {KIND[n.kind]} · {formatDay("en", n.date, { month: "short" })} · <span className={n.isPublished ? "font-semibold text-success" : ""}>{n.isPublished ? "Published" : "Draft"}</span>
                </p>
              </div>
              <QuickToggle label={`${n.titleEn || n.titleHi}: published`} text="Published" checked={n.isPublished} onChange={(v) => getRepos().news.save(n.id, { ...n, cover: n.cover ?? "", isPublished: v })} />
              {n.isPublished && <a className="btn btn-quiet" href={`/hi/news/${n.slug}`} target="_blank" rel="noopener">Open</a>}
              <button type="button" className="btn btn-quiet" aria-label={`Edit ${n.titleEn || n.titleHi}`} onClick={() => setEditing(n)}>Edit</button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={editing !== null} title={post ? "Edit post" : editing === "article" ? "Add article" : "Add news"} onClose={() => setEditing(null)} wide>
        {editing !== null && <NewsForm post={post} kind={typeof editing === "string" ? editing : editing.kind} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

function NewsForm({ post, kind, onDone }: { post: NewsPost | null; kind: NewsKind; onDone: () => void }) {
  const [v, setV] = useState({
    kind, titleHi: post?.titleHi ?? "", titleEn: post?.titleEn ?? "", bodyHi: post?.bodyHi ?? "", bodyEn: post?.bodyEn ?? "",
    author: post?.author ?? "", showAuthor: post?.showAuthor ?? true, cover: post?.cover ?? "", images: post?.images ?? [],
    date: post?.date ?? istDateKey(new Date()), slug: post?.slug ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: "titleHi" | "titleEn" | "bodyHi" | "bodyEn" | "author" | "date" | "slug") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }));

  const save = async (isPublished: boolean) => {
    setError(null);
    if (!v.titleHi.trim() && !v.titleEn.trim()) return setError("Write a title, in Hindi or English.");
    if (!v.date) return setError("Choose a date.");
    if (v.slug.trim() && !isInviteSlug(v.slug.trim())) return setError("Web address: 3–60 small English letters, digits and hyphens, e.g. annual-meeting.");
    setBusy(true);
    try {
      await getRepos().news.save(post?.id ?? null, { ...v, isPublished });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const live = post?.isPublished ?? false;
  const wait = busy || uploading;

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(true); }} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="n-th" className="field-label">Title (Hindi)</label><input id="n-th" lang="hi" maxLength={200} className="field" value={v.titleHi} onChange={set("titleHi")} /></div>
        <div><label htmlFor="n-te" className="field-label">Title (English)</label><input id="n-te" maxLength={200} className="field" value={v.titleEn} onChange={set("titleEn")} /></div>
        <div><label htmlFor="n-bh" className="field-label">Text (Hindi)</label><textarea id="n-bh" lang="hi" rows={8} maxLength={20000} className="field" value={v.bodyHi} onChange={set("bodyHi")} /></div>
        <div><label htmlFor="n-be" className="field-label">Text (English)</label><textarea id="n-be" rows={8} maxLength={20000} className="field" value={v.bodyEn} onChange={set("bodyEn")} /></div>
      </div>
      <p className="text-[0.9rem] text-ink-soft">Leave an empty line to start a new paragraph. A web address in the text becomes a link.</p>

      <div className="flex flex-wrap items-end gap-3">
        {v.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded photo
          <img src={v.cover} alt="" className="h-20 w-32 shrink-0 rounded object-cover ring-1 ring-brass" />
        ) : (
          <span className="flex h-20 w-32 shrink-0 items-center justify-center rounded bg-sand text-[0.85rem] text-ink-soft">No main photo</span>
        )}
        <div className="min-w-52 flex-1"><ImageUpload folder="news" label="Main photo (optional)" onUploaded={(u) => setV((o) => ({ ...o, cover: u.url }))} onBusy={setUploading} /></div>
        {v.cover && <button type="button" className="btn btn-quiet" onClick={() => setV((o) => ({ ...o, cover: "" }))}>Remove photo</button>}
      </div>

      <div className="space-y-2">
        <ImageUpload folder="news" multiple label="More photos (optional, choose several at once)" onUploaded={(u) => setV((o) => ({ ...o, images: [...o.images, u.url].slice(0, MAX_NEWS_PHOTOS) }))} onBusy={setUploading} />
        {v.images.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {v.images.map((src, i) => (
              <li key={src} className="text-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded photo */}
                <img src={src} alt="" className="h-20 w-28 rounded object-cover ring-1 ring-line" />
                <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-error" aria-label={`Remove photo ${i + 1}`} onClick={() => setV((o) => ({ ...o, images: o.images.filter((x) => x !== src) }))}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div><label htmlFor="n-d" className="field-label">Date</label><input id="n-d" type="date" className="field" value={v.date} onChange={set("date")} /></div>
        <div>
          <label htmlFor="n-k" className="field-label">Type</label>
          <select id="n-k" className="field" value={v.kind} onChange={(e) => setV((o) => ({ ...o, kind: e.target.value as NewsKind }))}>
            {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="n-a" className="field-label">Written by (optional)</label>
          <input id="n-a" maxLength={80} className="field" value={v.author} onChange={set("author")} />
          <label className="mt-1 flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-maroon" checked={v.showAuthor} onChange={(e) => setV((o) => ({ ...o, showAuthor: e.target.checked }))} /> Show this name</label>
        </div>
      </div>

      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-maroon">Web address (made for you)</summary>
        <label htmlFor="n-s" className="field-label">Last part of the address</label>
        <input id="n-s" className="field" value={v.slug} onChange={set("slug")} placeholder={slugify(v.titleEn) || "e.g. annual-meeting"} />
        {live && <p className="mt-1 text-[0.9rem] text-ink-soft">Links already shared stop working if you change it.</p>}
      </details>

      {error && <p role="alert" className="field-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={wait}>{uploading ? "Wait for the photo…" : busy ? "Saving…" : live ? "Save changes" : "Publish"}</button>
        <button type="button" className="btn btn-quiet" disabled={wait} onClick={() => save(false)}>{live ? "Take off the website" : "Save as draft"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
        {post && <DeleteButton confirm={confirmDelete} setConfirm={setConfirmDelete} onDelete={async () => { await getRepos().news.remove(post.id); onDone(); }} />}
      </div>
    </form>
  );
}
