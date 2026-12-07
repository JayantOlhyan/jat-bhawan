"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

/**
 * 2-step sign-in with an authenticator app (Google Authenticator, Microsoft
 * Authenticator, etc.).
 *  - "enrol": shows a QR code to scan once, then asks for a code to confirm it.
 *  - "challenge": asks for the current 6-digit code.
 * A correct code upgrades the session to aal2 (Supabase Auth sets the cookies).
 */
export function MfaForm({ mode }: { mode: "enrol" | "challenge" }) {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const sb = browserClient();
      if (!sb) return setError("Supabase is not configured.");
      const { data, error: listError } = await sb.auth.mfa.listFactors();
      if (listError) return setError("Could not load 2-step sign-in. Reload the page.");
      const verified = data?.totp.find((f) => f.status === "verified");
      if (verified) return setFactorId(verified.id);
      if (mode === "challenge") return setError("No authenticator is set up. Ask for it to be reset.");
      // Remove half-finished set-ups, then start a fresh one.
      for (const f of data?.all ?? []) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data: enrol, error: e } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Jat Bhawan admin ${new Date().toISOString().slice(0, 10)}` });
      if (e || !enrol) return setError(e?.message ?? "Could not start 2-step set-up.");
      setFactorId(enrol.id);
      setQr(enrol.totp.qr_code);
      setSecret(enrol.totp.secret);
    })();
  }, [mode]);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = browserClient();
    if (!factorId || !sb) return;
    setBusy(true);
    setError(null);
    const { error: err } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (err) return setError("That code didn't work. Check the time on your phone and try the newest code.");
    router.replace("/admin");
    router.refresh();
  };

  return (
    <>
      <form onSubmit={verify} className="card mt-6 space-y-4 p-6" data-testid="mfa-form">
        {qr && (
          <div className="space-y-2">
            <p>Scan this with an authenticator app (Google Authenticator or Microsoft Authenticator). You only do this once.</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- data: URL from Supabase */}
            <img src={qr} alt="2-step sign-in QR code" width={200} height={200} className="mx-auto rounded-md bg-white p-2" />
            {secret && <p className="text-[0.9rem] text-ink-soft">Can&apos;t scan? Enter this key: <code className="break-all">{secret}</code></p>}
          </div>
        )}
        {error && <p role="alert" className="rounded-md border border-error bg-error-tint p-3 text-error">{error}</p>}
        <div>
          <label htmlFor="code" className="field-label">6-digit code from the app</label>
          <input id="code" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" required className="field tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !factorId}>{busy ? "Checking…" : "Continue"}</button>
      </form>
      {mode === "enrol" ? (
        <Link href="/admin" className="mt-6 inline-flex min-h-11 items-center self-start text-sm font-semibold">← Not now, back to the panel</Link>
      ) : (
        <form method="post" action="/api/admin/logout" className="mt-6">
          <button type="submit" className="btn btn-quiet min-h-11 text-sm">Sign out</button>
        </form>
      )}
    </>
  );
}
