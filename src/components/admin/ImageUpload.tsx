"use client";

import { useState } from "react";

export interface Uploaded {
  url: string;
  width: number;
  height: number;
}

/** Longest side after shrinking. People are shown small; everything else can be full width. */
const MAX_SIDE: Record<string, number> = { members: 900, committee: 900 };

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This photo can't be read. Save it as JPEG or PNG and try again."));
    img.src = URL.createObjectURL(file);
  });
}

const toBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob | null>((resolve) => c.toBlob(resolve, type, 0.85));

/**
 * Photos straight from a phone are 5–12 MB: redraw them here at the size the
 * site needs, so any photo can be chosen and it uploads fast. Redrawing also
 * drops the hidden data in the file (where and when it was taken).
 */
async function shrink(file: File, max: number): Promise<{ file: File; width: number; height: number }> {
  const img = await load(file);
  try {
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't prepare the photo.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Safari can't write WebP and hands back a PNG: use JPEG there, on white, not black.
    let blob = await toBlob(canvas, "image/webp");
    if (blob?.type !== "image/webp") {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      blob = await toBlob(canvas, "image/jpeg");
    }
    if (!blob) throw new Error("This browser can't prepare the photo.");
    return { file: new File([blob], "photo", { type: blob.type }), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

/** Uploads images to Storage (one, or several with `multiple`) and reports each one's public URL and pixel size. */
export function ImageUpload({ folder, label, multiple = false, onUploaded, onBusy }: {
  folder: string;
  label: string;
  multiple?: boolean;
  onUploaded: (u: Uploaded) => void;
  /** So a form can wait for the photo before it saves. */
  onBusy?: (busy: boolean) => void;
}) {
  const [busy, setBusyState] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setBusy = (b: boolean) => {
    setBusyState(b);
    onBusy?.(b);
  };
  return (
    <div>
      <label className="field-label">
        {label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple={multiple}
          className="field mt-1"
          disabled={busy}
          onChange={async (e) => {
            const input = e.target;
            const files = [...(input.files ?? [])];
            if (!files.length) return;
            setBusy(true);
            setError(null);
            try {
              for (const original of files) {
                const { file, ...size } = await shrink(original, MAX_SIDE[folder] ?? 2000);
                const body = new FormData();
                body.set("file", file);
                body.set("folder", folder);
                const res = await fetch("/api/admin/upload", { method: "POST", body });
                const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
                if (!res.ok || !json.url) throw new Error(json.error ?? "Upload failed. Try again.");
                onUploaded({ url: json.url, ...size });
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
            } finally {
              setBusy(false);
              input.value = "";
            }
          }}
        />
      </label>
      {busy && <p role="status" className="mt-1 text-ink-soft">Uploading…</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
    </div>
  );
}
