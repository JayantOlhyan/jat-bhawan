"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CalendarSkeleton } from "@/components/hall/CalendarSkeleton";
import { HallCalendar } from "@/components/hall/HallCalendar";
import { Field } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/SuccessCheck";
import { useFormGuard } from "@/components/ui/useFormGuard";
import { track } from "@/lib/analytics";
import { addDays, todayKeyIST } from "@/lib/calendar";
import { useLiveQuery } from "@/lib/data/hooks";
import { getRepos } from "@/lib/data";
import { RpcError } from "@/lib/data/http/repos";
import { ROOMS_EVENT } from "@/lib/events";
import { formatDay, whatsappLink, type AppLocale } from "@/lib/format";
import { freeForStay, freeOn, MAX_NIGHTS, roomDayStatus, type RoomAvailability } from "@/lib/rooms";
import { roomEnquirySchema, type RoomEnquiryInput, type RoomEnquiryValues } from "@/lib/schemas";

/**
 * The guest-room booking on /rooms: pick a check-in date on the calendar,
 * say how many rooms and nights, and send. The calendar shows how many of the
 * rooms are free each night (confirmed bookings only), and a stay with too few
 * free on any night cannot be sent. It goes to the office as an enquiry of type
 * "rooms", which never marks the hall calendar.
 */
export function RoomBooking({ officePhone }: { officePhone: string }) {
  const t = useTranslations("Rooms");
  const te = useTranslations("Enquiry");
  const tv = useTranslations("Validation");
  const tc = useTranslations("Common");
  const locale = useLocale() as AppLocale;

  // Clock-dependent state starts after mount so the static HTML never disagrees with the browser.
  const [today, setToday] = useState<string | null>(null);
  const [view, setView] = useState<{ year: number; month: number } | null>(null);
  const [focused, setFocused] = useState("");
  useEffect(() => {
    const k = todayKeyIST();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialise from the browser clock after hydration
    setToday(k);
    setView({ year: Number(k.slice(0, 4)), month: Number(k.slice(5, 7)) - 1 });
    setFocused(k);
  }, []);

  // The month on screen and the two after it, so a stay that runs into the next month is counted too.
  const from = view ? new Date(Date.UTC(view.year, view.month, 1)).toISOString().slice(0, 10) : "";
  const to = view ? new Date(Date.UTC(view.year, view.month + 3, 0)).toISOString().slice(0, 10) : "";
  const loaded = useLiveQuery<{ from: string; to: string; rooms: RoomAvailability | null } | null>(
    async (r) => {
      if (!from) return null;
      try {
        return { from, to, rooms: await r.bookings.publicRooms(from, to) };
      } catch {
        return { from, to, rooms: null };
      }
    },
    [from, to],
    ["bookings"],
    null,
  );
  const current = loaded?.from === from ? loaded : null;
  const rooms = current?.rooms ?? null;

  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RoomEnquiryInput, unknown, RoomEnquiryValues>({
    resolver: (values, ctx, opts) => zodResolver(roomEnquirySchema(today ?? "0000-00-00"))(values, ctx, opts),
    defaultValues: { name: "", mobile: "", date: "", nights: 1, rooms: 1, guests: 2, message: "" },
    mode: "onTouched",
  });
  const date = useWatch({ control, name: "date" });
  const nights = useWatch({ control, name: "nights" });
  const wanted = useWatch({ control, name: "rooms" });
  // Only judged for a stay that lies wholly in the nights loaded; otherwise the office checks it.
  const stayKnown = !!rooms && !!date && nights >= 1 && nights <= MAX_NIGHTS && date >= from && addDays(date, nights - 1) <= to;
  const free = stayKnown ? freeForStay(rooms, date, nights) : null;
  const tooFew = free !== null && wanted > free;
  const [done, setDone] = useState<{ date: string; rooms: number; nights: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const bot = useFormGuard();
  const err = (k?: string) => (k ? tv(k as Parameters<typeof tv>[0]) : undefined);

  const onSubmit = async (v: RoomEnquiryValues) => {
    if (tooFew) return;
    setFailed(null);
    try {
      await bot.ready();
      await getRepos().bookings.createEnquiry({
        date: v.date,
        slot: "full",
        name: v.name,
        mobile: v.mobile,
        eventType: ROOMS_EVENT,
        guests: v.guests,
        message: v.message,
        rooms: v.rooms,
        nights: v.nights,
      }, bot.guard());
    } catch (e) {
      setFailed(e instanceof RpcError && e.status === 429 ? tc("rateLimited") : te("error"));
      return;
    }
    setDone({ date: v.date, rooms: v.rooms, nights: v.nights });
    track("room_enquiry", { rooms: v.rooms, nights: v.nights });
  };

  const num = (n: "nights" | "rooms" | "guests", max: number) => (
    <Field label={t(n)} error={err(errors[n]?.message)} required>
      {(p) => <input {...p} {...register(n, { valueAsNumber: true })} type="number" inputMode="numeric" min={1} max={max} className="field" />}
    </Field>
  );

  return (
    <div className="grid gap-(--space-lg)">
      <div>
        {view && today && current ? (
          <HallCalendar
            year={view.year}
            month={view.month}
            onMonthChange={(year, month) => setView({ year, month })}
            entries={[]}
            today={today}
            focused={focused}
            onFocusDay={setFocused}
            selected={date || null}
            legend={!!rooms}
            day={(k) => (rooms ? { status: roomDayStatus(rooms, k), text: t("freeCount", { count: freeOn(rooms, k) }) } : { status: "available", text: "" })}
            note={rooms ? t("nightsNote", { total: rooms.total }) : undefined}
            onSelect={(k) => {
              setValue("date", k, { shouldValidate: true });
              document.getElementById("room-enquiry")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        ) : (
          <CalendarSkeleton label={tc("loading")} />
        )}
        {current && !rooms && <p className="mt-(--space-sm) rounded-(--radius-card) bg-sand p-4 text-ink-soft" role="status">{t("unavailable")}</p>}
        <p className="mt-(--space-sm) text-sm text-muted">{t("calendarNote")}</p>
      </div>

      <div id="room-enquiry" className="border-t border-line pt-(--space-lg)">
        {done ? (
          <div className="reveal-in rounded-(--radius-card) border border-success bg-success-tint p-(--space-lg)" role="status" data-testid="room-enquiry-done">
            <h3 className="flex items-center gap-(--space-sm) font-heading text-2xl font-normal text-maroon">
              <SuccessCheck />
              <span className="min-w-0">{te("thanksTitle")}</span>
            </h3>
            <p className="mt-3 text-lg">{t("thanks", { rooms: done.rooms, date: formatDay(locale, done.date) })}</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <a
                className="btn btn-primary"
                target="_blank"
                rel="noopener noreferrer"
                href={whatsappLink(t("waText", { rooms: done.rooms, nights: done.nights, date: formatDay(locale, done.date) }), officePhone)}
              >
                {tc("whatsapp")}
              </a>
              <button type="button" className="btn btn-quiet" onClick={() => { reset(); setDone(null); }}>
                {te("another")}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="relative space-y-4" data-testid="room-enquiry-form">
            {bot.field}
            <Field label={t("checkIn")} error={err(errors.date?.message)} required>
              {(p) => <input {...p} {...register("date")} type="date" min={today ?? undefined} className="field" />}
            </Field>
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              {num("nights", 30)}
              {num("rooms", 24)}
              {num("guests", 2000)}
            </div>
            {/* Always in the page, so a screen reader hears it change. */}
            <p role="status" data-testid="rooms-free" className={free === null ? "sr-only" : tooFew ? "rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error" : "text-ink-soft"}>
              {free === null ? "" : tooFew ? t("notEnough", { count: free }) : t("freeForStay", { count: free })}
            </p>
            <Field label={te("name")} error={err(errors.name?.message)} required>
              {(p) => <input {...p} {...register("name")} autoComplete="name" className="field" />}
            </Field>
            <Field label={te("mobile")} error={err(errors.mobile?.message)} required>
              {(p) => <input {...p} {...register("mobile")} type="tel" inputMode="tel" autoComplete="tel-national" className="field" />}
            </Field>
            <Field label={te("message")} error={err(errors.message?.message)}>
              {(p) => <textarea {...p} {...register("message")} rows={3} className="field" />}
            </Field>
            {failed && <p role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error">{failed}</p>}
            <button type="submit" className="btn btn-primary w-full text-lg" disabled={isSubmitting || !today || tooFew} aria-busy={isSubmitting}>
              {t("submit")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
