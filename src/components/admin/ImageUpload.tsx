"use client";

import { useState } from "react";

export interface Uploaded {
  url: string;
  width: number;
  height: number;
}

function measure(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => resolve({ width: 1, height: 1 });
    img.src = URL.createObjectURL(file);
  });
}

/** Uploads one image to Storage and reports its public URL and pixel size. */
export function ImageUpload({ folder, label, onUploaded }: { folder: string; label: string; onUploaded: (u: Uploaded) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <label className="field-label">
        {label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="field mt-1"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            setError(null);
            try {
              const size = await measure(file);
              const body = new FormData();
              body.set("file", file);
              body.set("folder", folder);
              const res = await fetch("/api/admin/upload", { method: "POST", body });
              const json = (await res.json()) as { url?: string; error?: string };
              if (!res.ok || !json.url) throw new Error(json.error ?? "Upload failed");
              onUploaded({ url: json.url, ...size });
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
            } finally {
              setBusy(false);
              e.target.value = "";
            }
          }}
        />
      </label>
      {busy && <p className="mt-1 text-ink-soft">Uploading…</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
    </div>
  );
}
