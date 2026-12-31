"use client";

import { useState } from "react";
import { ImageUpload } from "./ImageUpload";

/** Small pieces the admin screens share. */

const message = (e: unknown) => (e instanceof Error ? e.message : "Could not save. Try again.");

/** A checkbox that saves the moment it is changed. `label` is read out; the column header is what is seen. */
export function QuickToggle({ checked, label, text, disabled = false, onChange }: {
  checked: boolean;
  label: string;
  /** Words beside the box, when there is no column header. */
  text?: string;
  disabled?: boolean;
  onChange: (v: boolean) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        className="size-5 accent-maroon"
        aria-label={label}
        checked={checked}
        disabled={busy || disabled}
        onChange={async (e) => {
          setBusy(true);
          setError(null);
          try {
            await onChange(e.target.checked);
          } catch (err) {
            setError(message(err));
          } finally {
            setBusy(false);
          }
        }}
      />
      {text}
      {error && <span role="alert" className="text-sm text-error">{error}</span>}
    </label>
  );
}

export function PhotoField({ photo, setPhoto, folder, onBusy }: { photo: string; setPhoto: (v: string) => void; folder: string; onBusy?: (b: boolean) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded photo
        <img src={photo} alt="" className="size-20 shrink-0 rounded-full object-cover ring-1 ring-brass" />
      ) : (
        <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-sand text-[0.8rem] text-ink-soft">No photo</span>
      )}
      <div className="min-w-52 flex-1">
        <ImageUpload folder={folder} label={photo ? "Change photo (square works best)" : "Photo (square works best)"} onUploaded={(u) => setPhoto(u.url)} onBusy={onBusy} />
      </div>
      {photo && <button type="button" className="btn btn-quiet" onClick={() => setPhoto("")}>Remove photo</button>}
    </div>
  );
}

export function DeleteButton({ confirm, setConfirm, onDelete }: { confirm: boolean; setConfirm: (v: boolean) => void; onDelete: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  return confirm ? (
    <>
      <button
        type="button"
        className="btn btn-primary bg-error"
        onClick={async () => {
          setError(null);
          try {
            await onDelete();
          } catch (err) {
            setError(message(err));
          }
        }}
      >
        Yes, delete permanently
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => setConfirm(false)}>Keep</button>
      {error && <p role="alert" className="field-error">{error}</p>}
    </>
  ) : (
    <button type="button" className="btn btn-quiet text-error" onClick={() => setConfirm(true)}>Delete…</button>
  );
}
