"use client";

import { useState } from "react";
import { isLive } from "@/lib/data";

/** Ordered list of photo URLs with upload (to the public bucket), move up/down and remove. */
export function PhotoPicker({ value, onChange, folder, max = 12 }: { value: string[]; onChange: (v: string[]) => void; folder: string; max?: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (!isLive) return setError("Photo upload works once the live database is connected.");
    setBusy(true);
    setError(null);
    const next = [...value];
    for (const file of Array.from(files).slice(0, max - value.length)) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) { setError(body.error ?? "Upload failed."); break; }
      next.push(body.url);
    }
    onChange(next);
    setBusy(false);
  };

  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {value.map((url, i) => (
          <li key={url} className="relative overflow-hidden rounded-md border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
            <img src={url} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
            <div className="flex justify-between bg-surface p-1 text-[0.85rem]">
              <button type="button" className="px-2" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier">←</button>
              <button type="button" className="px-2 text-error" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>
              <button type="button" className="px-2" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Move later">→</button>
            </div>
            {i === 0 && <span className="absolute left-1 top-1 rounded bg-maroon px-1 text-[0.75rem] text-ivory">Cover</span>}
          </li>
        ))}
      </ul>
      {value.length < max && (
        <label className="btn btn-quiet cursor-pointer">
          {busy ? "Uploading…" : "Add photos"}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
        </label>
      )}
      {error && <p role="alert" className="text-error">{error}</p>}
    </div>
  );
}
