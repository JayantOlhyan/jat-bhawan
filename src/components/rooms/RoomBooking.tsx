"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { QuoteBox } from "@/components/booking/QuoteBox";
import { useQuote } from "@/components/booking/useQuote";
import { track } from "@/lib/analytics";
import { todayKeyIST } from "@/lib/calendar";
import { getRepos } from "@/lib/data";
import { fromDay, toDay } from "@/lib/data/pricing";
import { BookingConflictError } from "@/lib/data/repos";
import type { Resource } from "@/lib/data/types";
import { formatDay, pick, whatsappLink, type AppLocale } from "@/lib/format";
import { MOBILE_RE, normaliseMobile } from "@/lib/schemas";

const DAY = 86_400_000;

export function RoomBooking({ rooms, officePhone }: { rooms: Resource[]; officePhone: string }) {
  const t = useTranslations("Rooms");
  const tb = useTranslations("Booking");
  const tv = useTranslations("Validation");
  const tCommon = useTranslations("Common");
  const locale = useLocale() as AppLocale;

  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser clock after hydration
    setToday(todayKeyIST());
  }, []);

  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [checkIn, setCheckIn] = useState("");
  const [nights, setNights] = useState(1);
  const [count, setCount] = useState(1);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [purpose, setPurpose] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ no: string; what: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const room = rooms.find((r) => r.id === roomId);
  const lastNight = checkIn ? fromDay(toDay(checkIn) + (nights - 1) * DAY) : "";
  const checkout = checkIn ? fromDay(toDay(checkIn) + nights * DAY) : "";
  const input = useMemo(
    () => (room && checkIn && nights >= 1 && count >= 1 ? { resourceId: room.id, dateFrom: checkIn, dateTo: lastNight, slot: "night" as const, units: count } : null),
    [room, checkIn, lastNight, nights, count],
  );
  const { quote, loading, error } = useQuote(input, tb("noRate"));

  if (!rooms.length) return <p className="text-ink-soft">{t("none")}</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!checkIn || (today && checkIn < today)) next.checkIn = tv("datePast");
    if (name.trim().length < 2) next.name = tv("name");
    if (!MOBILE_RE.test(normaliseMobile(mobile))) next.mobile = tv("mobile");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) next.email = tv("email");
    setErrors(next);
    if (Object.keys(next).length || !room || !input || (quote && !quote.available)) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const b = await getRepos().bookings.request({
        ...input, name: name.trim(), mobile: normaliseMobile(mobile), email: email.trim() || undefined,
        eventType: purpose.trim() || undefined,
      });
      const what = `${pick(locale, room.nameHi, room.nameEn)} · ${tb("rooms", { count })} · ${formatDay(locale, checkIn)} · ${tb("nights", { count: nights })}`;
      setDone({ no: b.bookingNo ?? b.id.slice(0, 8), what });
      track("room_request", { nights, rooms: count });
    } catch (err) {
      setSubmitError(err instanceof BookingConflictError ? tb("unavailable") : err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-(--radius-card) border border-success bg-success-tint p-(--space-lg)" role="status" data-testid="room-done">
        <h3 className="font-heading text-2xl font-normal text-maroon">{tb("requestTitle")}</h3>
        <p className="mt-3 text-lg">{tb("requestBody", { no: done.no })}</p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={whatsappLink(tb("waText", { no: done.no, what: done.what }), officePhone)}>{tCommon("whatsapp")}</a>
          <button type="button" className="btn btn-quiet" onClick={() => { setDone(null); setCheckIn(""); }}>{tb("another")}</button>
        </div>
      </div>
    );
  }

  const fieldErr = (k: string) => errors[k] && <p id={`${k}-err`} className="field-error">{errors[k]}</p>;
  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-testid="room-form">
      <div>
        <label htmlFor="room" className="field-label">{t("roomType")}</label>
        <select id="room" className="field" value={roomId} onChange={(e) => { setRoomId(e.target.value); setCount(1); }}>
          {rooms.map((r) => <option key={r.id} value={r.id}>{pick(locale, r.nameHi, r.nameEn)}</option>)}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="checkin" className="field-label">{t("checkIn")} *</label>
          <input id="checkin" type="date" className="field" min={today ?? undefined} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} aria-invalid={!!errors.checkIn} aria-describedby={errors.checkIn ? "checkIn-err" : undefined} />
          {fieldErr("checkIn")}
        </div>
        <div>
          <label htmlFor="nights" className="field-label">{t("nights")}</label>
          <select id="nights" className="field" value={nights} onChange={(e) => setNights(Number(e.target.value))}>
            {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{tb("nights", { count: n })}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="count" className="field-label">{t("count")}</label>
          <select id="count" className="field" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {Array.from({ length: room?.units ?? 1 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{tb("rooms", { count: n })}</option>)}
          </select>
        </div>
      </div>
      {checkout && <p className="text-ink-soft">{t("checkout", { date: formatDay(locale, checkout) })}</p>}
      <QuoteBox quote={quote} loading={loading} error={error} />
      <div>
        <label htmlFor="rname" className="field-label">{t("name")} *</label>
        <input id="rname" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-err" : undefined} />
        {fieldErr("name")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="rmobile" className="field-label">{t("mobile")} *</label>
          <input id="rmobile" type="tel" inputMode="tel" autoComplete="tel-national" className="field" value={mobile} onChange={(e) => setMobile(e.target.value)} aria-invalid={!!errors.mobile} aria-describedby={errors.mobile ? "mobile-err" : undefined} />
          {fieldErr("mobile")}
        </div>
        <div>
          <label htmlFor="remail" className="field-label">{t("email")}</label>
          <input id="remail" type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />
          {fieldErr("email")}
        </div>
      </div>
      <div>
        <label htmlFor="rpurpose" className="field-label">{t("purpose")}</label>
        <input id="rpurpose" className="field" maxLength={120} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
      </div>
      {submitError && <p role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error">{submitError}</p>}
      <p className="text-[0.95rem] text-ink-soft">{tb("requestNote")}</p>
      <button type="submit" className="btn btn-primary w-full text-lg" disabled={submitting || !today || (quote ? !quote.available : false)}>{tb("submit")}</button>
    </form>
  );
}
