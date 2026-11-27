"use client";

import { useState } from "react";

/** Runs an admin action with a busy flag and a single result message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const run = async (fn: () => Promise<unknown>, ok?: string): Promise<boolean> => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
      if (ok) setMessage({ kind: "ok", text: ok });
      return true;
    } catch (e) {
      setMessage({ kind: "bad", text: e instanceof Error ? e.message : String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const banner = message && (
    <p role={message.kind === "bad" ? "alert" : "status"} className={`rounded-md border p-3 font-semibold ${message.kind === "ok" ? "border-success bg-success-tint text-success" : "border-error bg-error-tint text-error"}`}>
      {message.text}
    </p>
  );
  return { busy, run, banner, setMessage };
}

export const rupees = (paise: number) => String(Math.round(paise / 100));
export const toPaise = (rupeesText: string) => Math.round(Number(rupeesText || 0) * 100);
export const lines = (text: string) => text.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
