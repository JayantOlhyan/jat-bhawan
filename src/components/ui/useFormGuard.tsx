"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { MIN_FILL_MS, type FormGuard } from "@/lib/abuse/form-guard";

/**
 * The public forms' bot check (see src/lib/abuse/form-guard.ts): a hidden
 * honeypot field to put inside the form, the guard to send with the request,
 * and `ready()`, which waits until the form has been open 3 s so a quick
 * person is never mistaken for a bot.
 */
export function useFormGuard() {
  const t = useTranslations("Common");
  const shownAt = useRef(0);
  const honeypot = useRef<HTMLInputElement>(null);
  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  const guard = (): FormGuard => ({ website: honeypot.current?.value ?? "", startedAt: shownAt.current || undefined });
  const ready = async () => {
    const left = MIN_FILL_MS + 100 - (Date.now() - shownAt.current);
    if (shownAt.current && left > 0) await new Promise((r) => setTimeout(r, left));
  };
  const field = (
    <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] size-px overflow-hidden">
      <label>
        {t("honeypot")}
        <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
  return { field, guard, ready };
}
