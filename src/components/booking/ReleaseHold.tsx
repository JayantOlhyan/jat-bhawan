"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** The customer gives the slot back, after a second press to be sure. */
export function ReleaseHold({ token }: { token: string }) {
  const t = useTranslations("Slots");
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const release = async () => {
    setBusy(true);
    setFailed(false);
    const res = await fetch("/api/booking/release", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => null);
    setBusy(false);
    // 409: it changed meanwhile; the reloaded page says how.
    if (res?.ok || res?.status === 409) return router.refresh();
    setFailed(true);
  };

  return (
    <div className="mt-(--space-lg) border-t border-line pt-(--space-md)">
      {asking ? (
        <>
          <p className="font-medium">{t("releaseAsk")}</p>
          <div className="mt-(--space-sm) flex flex-wrap gap-(--space-sm)">
            <button type="button" className="btn btn-outline" onClick={release} disabled={busy} aria-busy={busy}>{t("releaseYes")}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setAsking(false)}>{t("releaseNo")}</button>
          </div>
          {failed && <p role="alert" className="field-error mt-(--space-sm)">{t("releaseError")}</p>}
        </>
      ) : (
        <button type="button" className="btn btn-quiet" onClick={() => setAsking(true)}>{t("release")}</button>
      )}
    </div>
  );
}
