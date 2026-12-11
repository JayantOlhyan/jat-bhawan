"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { EVENT_TYPES, ROOMS_EVENT } from "@/lib/events";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Field } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/SuccessCheck";
import { useFormGuard } from "@/components/ui/useFormGuard";
import { track } from "@/lib/analytics";
import { freeHalls, slotTaken, todayKeyIST } from "@/lib/calendar";
import { getRepos } from "@/lib/data";
import { RpcError } from "@/lib/data/http/repos";
import { useLiveQuery } from "@/lib/data/hooks";
import type { PublicBookingDay } from "@/lib/data/repos";
import type { BookingSlot, Hall } from "@/lib/data/types";
import { HALLS, isHall } from "@/lib/halls";
import { formatDay, whatsappLink, type AppLocale } from "@/lib/format";
import { enquirySchema, type EnquiryInput, type EnquiryValues } from "@/lib/schemas";
import { ENQUIRE_EVENT, type EnquireDetail } from "./EnquireLink";
import { CalendarSkeleton } from "./CalendarSkeleton";
import { HallCalendar } from "./HallCalendar";

/** Guest rooms have their own form on /rooms, so the hall form leaves them out. */
const EVENTS = EVENT_TYPES.filter((e) => e !== ROOMS_EVENT);
const SLOTS: BookingSlot[] = ["full", "morning", "evening"];

function rangeFor(year: number, month: number) {
  const from = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(year, month + 2, 0)).toISOString().slice(0, 10);
  return { from, to };
}

export function HallBooking({ officePhone }: { officePhone: string }) {
  const t = useTranslations("Enquiry");
  const tc = useTranslations("Calendar");
  const tv = useTranslations("Validation");
  const tCommon = useTranslations("Common");
  const locale = useLocale() as AppLocale;

  // Clock-dependent state starts after mount so the static HTML never disagrees with the browser.
  const [today, setToday] = useState<string | null>(null);
  const [view, setView] = useState<{ year: number; month: number } | null>(null);
  const [focused, setFocused] = useState<string>("");
  useEffect(() => {
    const k = todayKeyIST();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialise from the browser clock after hydration
    setToday(k);
    setView({ year: Number(k.slice(0, 4)), month: Number(k.slice(5, 7)) - 1 });
    setFocused(k);
  }, []);

  const range = view ? rangeFor(view.year, view.month) : { from: "", to: "" };
  const availability = useLiveQuery<{ monthStart: string; entries: PublicBookingDay[] | null } | null>(
    async (r) => {
      if (!range.from) return null;
      try {
        return { monthStart: range.from, entries: await r.bookings.publicCalendar(range.from, range.to) };
      } catch {
        return { monthStart: range.from, entries: null };
      }
    },
    [range.from, range.to],
    ["bookings"],
    null,
  );
  const currentAvailability = availability?.monthStart === range.from ? availability : null;
  const entries = availability?.entries ?? [];

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EnquiryInput, unknown, EnquiryValues>({
    resolver: (values, ctx, opts) => zodResolver(enquirySchema(today ?? "0000-00-00"))(values, ctx, opts),
    defaultValues: { name: "", mobile: "", eventType: "wedding", date: "", slot: "full", hall: "", guests: 200, message: "" },
    mode: "onTouched",
  });
  const date = useWatch({ control, name: "date" });
  const slot = useWatch({ control, name: "slot" });
  // A guest-room enquiry has no hall slot, and a booked hall does not make the rooms unavailable.
  const forRooms = useWatch({ control, name: "eventType" }) === ROOMS_EVENT;
  // Two halls: the visitor may ask for one, or for either ("").
  const hallValue = useWatch({ control, name: "hall" });
  const hall: Hall | null = isHall(hallValue) ? hallValue : null;
  const dayEntries = entries.filter((e) => e.date === date);
  const free = date ? freeHalls(dayEntries, slot) : [...HALLS];
  const unavailable = !forRooms && !!date && slotTaken(dayEntries, slot, hall);
  const hallName = (h: Hall) => tc(`halls.${h}`);
  const [done, setDone] = useState<{ date: string; slot: BookingSlot; rooms: boolean } | null>(null);

  // "Enquire about rooms" / "Enquire about the rent" buttons elsewhere on the page (EnquireLink).
  useEffect(() => {
    const onEnquire = (e: Event) => {
      const want = (e as CustomEvent<EnquireDetail>).detail?.eventType;
      setDone(null);
      if (want) setValue("eventType", want);
      else if (getValues("eventType") === ROOMS_EVENT) setValue("eventType", "wedding");
    };
    window.addEventListener(ENQUIRE_EVENT, onEnquire);
    return () => window.removeEventListener(ENQUIRE_EVENT, onEnquire);
  }, [setValue, getValues]);
  const [failed, setFailed] = useState<string | null>(null);
  const bot = useFormGuard();
  const err = (k?: string) => (k ? tv(k as Parameters<typeof tv>[0]) : undefined);

  const onSubmit = async (v: EnquiryValues) => {
    if (unavailable) return;
    setFailed(null);
    try {
      await bot.ready();
      await getRepos().bookings.createEnquiry({
        date: v.date,
        slot: v.slot,
        hall: forRooms ? null : v.hall,
        name: v.name,
        mobile: v.mobile,
        eventType: v.eventType, // the key, e.g. "wedding": the admin shows its label
        guests: v.guests,
        message: v.message,
      }, bot.guard());
    } catch (e) {
      setFailed(e instanceof RpcError && e.status === 429 ? tCommon("rateLimited") : t("error"));
      return;
    }
    setDone({ date: v.date, slot: v.slot, rooms: v.eventType === ROOMS_EVENT });
    track("hall_enquiry", { event_type: v.eventType, slot: v.slot, hall: forRooms ? "" : v.hall ?? "either" });
  };

  return (
    <div className="grid gap-(--space-lg)">
      <div>
        {view && today && currentAvailability?.entries ? (
          <HallCalendar
            year={view.year}
            month={view.month}
            onMonthChange={(year, month) => setView({ year, month })}
            entries={entries}
            today={today}
            focused={focused}
            onFocusDay={setFocused}
            selected={date || null}
            onSelect={(k) => {
              setValue("date", k, { shouldValidate: true });
              document.getElementById("enquiry")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        ) : currentAvailability ? (
          <p className="rounded-(--radius-card) bg-sand p-4 text-ink-soft" role="status">{tc("unavailable")}</p>
        ) : (
          <CalendarSkeleton label={tCommon("loading")} />
        )}
      </div>

      <div id="enquiry" className="border-t border-line pt-(--space-lg)">
        {done ? (
          <div className="reveal-in rounded-(--radius-card) border border-success bg-success-tint p-(--space-lg)" role="status" data-testid="enquiry-done">
            <h3 className="flex items-center gap-(--space-sm) font-heading text-2xl font-normal text-maroon">
              <SuccessCheck />
              <span className="min-w-0">{t("thanksTitle")}</span>
            </h3>
            <p className="mt-3 text-lg">
              {done.rooms
                ? t("thanksRooms", { date: formatDay(locale, done.date) })
                : t("thanksBody", { date: formatDay(locale, done.date), slot: tc(`slots.${done.slot}`) })}
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <a
                className="btn btn-primary"
                target="_blank"
                rel="noopener noreferrer"
                href={whatsappLink(
                  done.rooms
                    ? t("waTextRooms", { date: formatDay(locale, done.date) })
                    : t("waText", { date: formatDay(locale, done.date), slot: tc(`slots.${done.slot}`) }),
                  officePhone,
                )}
              >
                {tCommon("whatsapp")}
              </a>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  reset();
                  setDone(null);
                }}
              >
                {t("another")}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative space-y-4" data-testid="enquiry-form">
            {bot.field}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("date")} error={err(errors.date?.message)} required>
                {(p) => <input {...p} {...register("date")} type="date" min={today ?? undefined} className="field" />}
              </Field>
              {!forRooms && (
                <Field label={t("slot")} error={undefined} required>
                  {(p) => (
                    <select {...p} {...register("slot")} className="field">
                      {SLOTS.map((s) => <option key={s} value={s}>{tc(`slots.${s}`)}</option>)}
                    </select>
                  )}
                </Field>
              )}
            </div>
            {/* Not for guest rooms: they are not a hall. A hall already booked for the chosen date and slot says so. */}
            {!forRooms && (
              <Field label={t("hall")} error={undefined}>
                {(p) => (
                  <select {...p} {...register("hall")} className="field" data-testid="enquiry-hall">
                    <option value="">{t("hallEither")}</option>
                    {HALLS.map((h) => (
                      <option key={h} value={h}>{free.includes(h) ? hallName(h) : t("hallTaken", { hall: hallName(h) })}</option>
                    ))}
                  </select>
                )}
              </Field>
            )}
            {unavailable && (
              <p role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error">
                {hall && free.length ? t("hallUnavailable", { hall: hallName(hall) }) : t("unavailable")}
              </p>
            )}
            {!forRooms && !!date && !unavailable && !hall && free.length === 1 && (
              <p role="status" className="rounded-(--radius-card) border border-line bg-sand p-3 font-medium text-ink">
                {t("onlyHallFree", { hall: hallName(free[0]) })}
              </p>
            )}
            <Field label={t("name")} error={err(errors.name?.message)} required>
              {(p) => <input {...p} {...register("name")} autoComplete="name" className="field" />}
            </Field>
            <Field label={t("mobile")} error={err(errors.mobile?.message)} required>
              {(p) => <input {...p} {...register("mobile")} type="tel" inputMode="tel" autoComplete="tel-national" className="field" />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("eventType")} error={err(errors.eventType?.message)} required>
                {(p) => (
                  <select {...p} {...register("eventType")} className="field">
                    {EVENTS.map((e) => <option key={e} value={e}>{t(`events.${e}`)}</option>)}
                  </select>
                )}
              </Field>
              <Field label={t("guests")} error={err(errors.guests?.message)} required>
                {(p) => <input {...p} {...register("guests", { valueAsNumber: true })} type="number" inputMode="numeric" min={1} max={2000} className="field" />}
              </Field>
            </div>
            <Field label={t("message")} error={err(errors.message?.message)}>
              {(p) => <textarea {...p} {...register("message")} rows={3} className="field" />}
            </Field>
            {failed && <p role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error" data-testid="enquiry-failed">{failed}</p>}
            <button type="submit" className="btn btn-primary w-full text-lg" disabled={isSubmitting || unavailable || !today} aria-busy={isSubmitting}>
              {t("submit")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
