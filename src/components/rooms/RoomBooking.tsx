"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CalendarSkeleton } from "@/components/hall/CalendarSkeleton";
import { HallCalendar } from "@/components/hall/HallCalendar";
import { Field } from "@/components/ui/Field";
import { EnquirySent } from "@/components/ui/EnquirySent";
import { useFormGuard } from "@/components/ui/useFormGuard";
import { track } from "@/lib/analytics";
import { addDays, todayKeyIST } from "@/lib/calendar";
import { useLiveQuery } from "@/lib/data/hooks";
import { getRepos } from "@/lib/data";
import { HOLD_LIMIT, HOLDS_OFF, ROOMS_FULL, ROOMS_HELD, type HoldResult } from "@/lib/data/repos";
import { HoldDone } from "@/components/booking/HoldDone";
import { RpcError } from "@/lib/data/http/repos";
import { enquiryMessage } from "@/lib/enquiry-message";
import { ROOMS_EVENT } from "@/lib/events";
import { formatDay, whatsappLink, type AppLocale } from "@/lib/format";
import { freeForStay, freeIfHoldsEnd, freeOn, MAX_NIGHTS, roomDayStatus, type RoomAvailability } from "@/lib/rooms";
import { roomEnquirySchema, type RoomEnquiryInput, type RoomEnquiryValues } from "@/lib/schemas";

/**
 * The guest-room booking on /rooms: pick a check-in date on the calendar,
 * say how many rooms and nights, and send. The calendar shows how many of the
 * rooms are free each night. Free rooms are held for a day while the office calls
 * (migration 0022); rooms that are only on hold for others can be waited for; a
 * stay that confirmed bookings leave no room for cannot be sent. Bookings of type
 * "rooms" never mark the hall calendar.
 */
export function RoomBooking({ officePhone }: { officePhone: string }) {
  const t = useTranslations("Rooms");
  const te = useTranslations("Enquiry");
  const tv = useTranslations("Validation");
  const tc = useTranslations("Common");
  const ts = useTranslations("Slots");
  const [turn, setTurn] = useState(0);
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
    [from, to, turn],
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
  const short = free !== null && wanted > free;
  // Enough once the holds run out: worth waiting for. Otherwise the rooms are simply gone.
  const waiting = short && !!rooms && wanted <= freeIfHoldsEnd(rooms, date, nights);
  const tooFew = short && !waiting;
  const holdHours = rooms?.holdHours ?? 0;
  const canHold = holdHours > 0 && !waiting;
  const [held, setHeld] = useState<{ hold: HoldResult; what: string; details: string } | null>(null);
  const [done, setDone] = useState<{ date: string; rooms: number; whatsappUrl: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const bot = useFormGuard();
  const err = (k?: string) => (k ? tv(k as Parameters<typeof tv>[0]) : undefined);

  const onSubmit = async (v: RoomEnquiryValues) => {
    if (tooFew) return;
    setFailed(null);
    const day = (k: string) => formatDay(locale, k, { weekday: "long" });
    // The whole form as a WhatsApp message to the Treasurer.
    const details = enquiryMessage(te("wa.roomsTitle"), [
      [te("wa.name"), v.name],
      [te("mobile"), v.mobile],
      [t("checkIn"), day(v.date)],
      [te("wa.checkOut"), day(addDays(v.date, v.nights))],
      [t("nights"), v.nights],
      [t("rooms"), v.rooms],
      [t("guests"), v.guests],
      [te("wa.message"), v.message],
    ]);
    try {
      await bot.ready();
      const input = {
        date: v.date,
        slot: "full" as const,
        name: v.name,
        mobile: v.mobile,
        eventType: ROOMS_EVENT,
        guests: v.guests,
        message: v.message,
        rooms: v.rooms,
        nights: v.nights,
      };
      if (canHold) {
        const hold = await getRepos().bookings.hold(input, bot.guard());
        if (hold) {
          setHeld({ hold, details, what: ts("roomsWhat", { rooms: v.rooms, nights: v.nights, date: formatDay(locale, v.date) }) });
          track("room_hold", { rooms: v.rooms, nights: v.nights });
          return;
        }
      } else {
        await getRepos().bookings.createEnquiry(input, bot.guard());
      }
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      if (code === ROOMS_FULL || code === ROOMS_HELD || code === HOLDS_OFF) {
        setTurn((n) => n + 1);
        return setFailed(ts("justTaken"));
      }
      if (code === HOLD_LIMIT) return setFailed(ts("limit"));
      setFailed(e instanceof RpcError && e.status === 429 ? tc("rateLimited") : te("error"));
      return;
    }
    const whatsappUrl = whatsappLink(details, officePhone);
    setDone({ date: v.date, rooms: v.rooms, whatsappUrl });
    track("room_enquiry", { rooms: v.rooms, nights: v.nights });
    // Same tab on purpose: after the save above, browsers block a new window. Phones open the app over this page.
    window.location.assign(whatsappUrl);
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
        {held ? (
          <HoldDone hold={held.hold} what={held.what} details={held.details} officePhone={officePhone} onAnother={() => { reset(); setHeld(null); }} />
        ) : done ? (
          <EnquirySent
            testId="room-enquiry-done"
            body={t("thanks", { rooms: done.rooms, date: formatDay(locale, done.date) })}
            whatsappUrl={done.whatsappUrl}
            onAnother={() => { reset(); setDone(null); }}
          />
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
              {free === null ? "" : tooFew ? t("notEnough", { count: free }) : waiting ? ts("roomsWait", { count: free }) : t("freeForStay", { count: free })}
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
              {canHold ? ts("holdRooms", { hours: holdHours }) : waiting ? ts("wait") : t("submit")}
            </button>
            <p className="text-center text-sm text-ink-soft">{canHold ? ts("holdNote") : te("waHint")}</p>
          </form>
        )}
      </div>
    </div>
  );
}
