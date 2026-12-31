"use client";

import { EVENT_LABEL_EN, EVENT_TYPES, eventLabelEn, isEventType, ROOMS_EVENT } from "@/lib/events";
import { useEffect, useState } from "react";
import { HallCalendar } from "@/components/hall/HallCalendar";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { addDays, todayKeyIST } from "@/lib/calendar";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import { BookingConflictError, HALL_REQUIRED, ROOMS_FULL, ROOMS_HELD, ROOMS_REQUIRED, SLOT_HELD, type PublicBookingDay } from "@/lib/data/repos";
import type { Booking, BookingRates, BookingSlot, BookingStatus, Hall, TrustSettings } from "@/lib/data/types";
import { formatDay } from "@/lib/format";
import { holdDeadline, isHeld } from "@/lib/holds";
import { HALL_LABEL_EN, HALLS, isHall } from "@/lib/halls";
import { formatINR } from "@/lib/money";
import { MAX_NIGHTS } from "@/lib/rooms";
import { MOBILE_RE, normaliseMobile } from "@/lib/schemas";
import { AdvancePanel, AskAdvanceForm } from "./BookingAdvance";

const NEXT: Record<BookingStatus, BookingStatus[]> = {
  enquiry: ["tentative", "confirmed", "rejected"],
  tentative: ["confirmed", "rejected", "cancelled"],
  confirmed: ["cancelled"],
  rejected: [],
  cancelled: [],
};
const STYLE: Record<BookingStatus, string> = {
  enquiry: "bg-sand text-ink border-line",
  tentative: "bg-warn-tint text-warn border-warn",
  confirmed: "bg-success-tint text-success border-success",
  rejected: "bg-error-tint text-error border-error",
  cancelled: "bg-ink text-ivory border-ink",
};
const SLOT = { full: "Full day", morning: "Morning", evening: "Evening" } as const;
const ACTION: Record<BookingStatus, string> = { enquiry: "", tentative: "Hold for them", confirmed: "Confirm", rejected: "Reject", cancelled: "Cancel" };

/** Guest rooms are booked like a hall but are not one: no hall, no slot, never on the hall calendar, never a clash. */
const isRooms = (b: Pick<Booking, "eventType">) => b.eventType === ROOMS_EVENT;
/** "6 rooms, 2 nights, out 20 December 2026", or that the numbers are missing. */
const stay = (b: Pick<Booking, "date" | "rooms" | "nights">) =>
  b.rooms && b.nights
    ? `${b.rooms} ${b.rooms === 1 ? "room" : "rooms"}, ${b.nights} ${b.nights === 1 ? "night" : "nights"}, check-out ${formatDay("en", addDays(b.date, b.nights))}`
    : "Rooms and nights not entered";
/** "Full day, Ground floor hall", "Evening, hall not chosen" or "Guest rooms". */
const where = (b: Pick<Booking, "eventType" | "slot" | "hall">) =>
  isRooms(b) ? "Guest rooms" : `${SLOT[b.slot]}, ${b.hall ? HALL_LABEL_EN[b.hall] : "hall not chosen"}`;
const NEEDS_HALL = "Choose the hall (Edit details → Hall) before confirming a hall booking.";
const NEEDS_ROOMS = "Enter the number of rooms and nights (Edit details) first.";
/** Refusals the database sends as a bare code (migrations 0021 and 0022). */
const CODE_TEXT: Record<string, string> = {
  [ROOMS_REQUIRED]: NEEDS_ROOMS,
  [ROOMS_FULL]: "Not enough guest rooms are free on every night of this stay. Change the dates or the number of rooms.",
  [SLOT_HELD]: "That hall is on hold for another booking on this date and slot. Wait for the hold to run out, or cancel that booking first.",
  [ROOMS_HELD]: "Some of these rooms are on hold for another booking. Wait for the hold to run out, or cancel that booking first.",
  BOOKING_CLOSED: "This booking is rejected or cancelled.",
  ADVANCE_AMOUNT: "The advance must be more than ₹0 and at most the rent.",
  ADVANCE_ALREADY_PAID: "That much advance has already been received. Enter a larger total to ask for more.",
  PAYMENT_PENDING: "A payment is waiting to be checked. Accept or reject it first.",
  PAYMENT_DECIDED: "This payment has already been checked.",
};
const problemText = (e: unknown, b: Pick<Booking, "date" | "slot" | "hall">) =>
  e instanceof BookingConflictError
    ? `Cannot confirm: the ${b.hall ? HALL_LABEL_EN[b.hall] : "hall"} is already confirmed for another booking on ${formatDay("en", b.date)} (${SLOT[b.slot]}).`
    : e instanceof Error && e.message === HALL_REQUIRED
      ? NEEDS_HALL
      : e instanceof Error
        ? CODE_TEXT[e.message] ?? e.message
        : String(e);

/** List filter: one hall, hall bookings with no hall yet, or guest rooms. */
type Kind = Hall | "none" | "rooms";
const KIND_LABEL: Record<Kind, string> = { ...HALL_LABEL_EN, none: "Hall not chosen", rooms: "Guest rooms" };
const kindOf = (b: Booking): Kind => (isRooms(b) ? "rooms" : (b.hall ?? "none"));
const KIND_STYLE: Record<Kind, string> = {
  ground: "border-maroon text-maroon",
  basement: "border-maroon text-maroon",
  none: "border-warn bg-warn-tint text-warn",
  rooms: "border-brass bg-sand text-ink",
};

export function BookingsAdmin() {
  const bookings = useLiveQuery<Booking[] | null>((r) => r.bookings.list(), [], ["bookings"], null);
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "">("");
  const [kindFilter, setKindFilter] = useState<Kind | "">("");
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  // Holds run out by the clock: look again every half minute.
  const [now, setNow] = useState(0);
  const [message, setMessage] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [view, setView] = useState<{ year: number; month: number } | null>(null);
  const [focused, setFocused] = useState("");
  const [paymentsOnly, setPaymentsOnly] = useState(false);
  const [asking, setAsking] = useState<Booking | null>(null);
  const office = useLiveQuery<{ rates: BookingRates; trust: TrustSettings } | null>(
    async (r) => {
      const [rates, trust] = await Promise.all([r.bookings.getRates(), r.trust.get()]);
      return { rates, trust };
    },
    [],
    ["settings"],
    null,
  );
  const [editing, setEditing] = useState<Booking | "new" | null>(null);
  useEffect(() => {
    const k = todayKeyIST();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser clock after hydration
    setToday(k);
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    setView({ year: Number(k.slice(0, 4)), month: Number(k.slice(5, 7)) - 1 });
    setFocused(k);
    // The dashboard's "Booking payments to check" links here with the filter on.
    setPaymentsOnly(new URLSearchParams(window.location.search).get("payments") === "pending");
    return () => window.clearInterval(tick);
  }, []);

  const change = async (b: Booking, status: BookingStatus) => {
    // Each hall is confirmed on its own, so a hall booking needs its hall first (the database refuses it too).
    if (status === "confirmed" && !isRooms(b) && !b.hall) {
      setMessage({ kind: "bad", text: `${b.name} — ${formatDay("en", b.date)}: ${NEEDS_HALL}` });
      return;
    }
    if (status === "confirmed" && isRooms(b) && !(b.rooms && b.nights)) {
      setMessage({ kind: "bad", text: `${b.name} — ${formatDay("en", b.date)}: ${NEEDS_ROOMS}` });
      return;
    }
    try {
      await getRepos().bookings.setStatus(b.id, status);
      setMessage({
        kind: "ok",
        text: `${b.name} — ${formatDay("en", b.date)} (${where(b)}) is now ${status}.${status === "confirmed" ? ` A confirmation is being sent to ${b.mobile}.` : ""}`,
      });
    } catch (e) {
      setMessage({ kind: "bad", text: problemText(e, b) });
    }
  };

  const extend = async (b: Booking) => {
    try {
      const saved = await getRepos().bookings.extendHold(b.id);
      setMessage({ kind: "ok", text: `${b.name}'s hold now runs until ${holdTime(saved.holdExpiresAt!)}.` });
    } catch (e) {
      setMessage({ kind: "bad", text: problemText(e, b) });
    }
  };

  if (!bookings) return <p className="text-ink-soft">Loading…</p>;
  // The hall calendar, as on the public page: both halls, no guest rooms.
  const calendarEntries: PublicBookingDay[] = bookings
    .filter((b) => !isRooms(b) && (b.status === "confirmed" || isHeld(b, now)))
    .map((b) => ({ date: b.date, slot: b.slot, hall: b.hall, status: b.status as "confirmed" | "tentative" }));
  const shown = bookings.filter(
    (b) => (!statusFilter || b.status === statusFilter) && (!kindFilter || kindOf(b) === kindFilter) && (!dayFilter || b.date === dayFilter) &&
      (!paymentsOnly || !!b.payments?.some((p) => p.status === "pending")),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">Hall and room bookings</h1>
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>Add booking</button>
      </div>
      {message && (
        <p role="alert" className={`rounded-md border p-3 font-semibold ${message.kind === "ok" ? "border-success bg-success-tint text-success" : "border-error bg-error-tint text-error"}`} data-testid="booking-msg">
          {message.text}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <div>
          {view && today && (
            <HallCalendar
              year={view.year}
              month={view.month}
              onMonthChange={(year, month) => setView({ year, month })}
              entries={calendarEntries}
              today="0000-00-00"
              focused={focused}
              onFocusDay={setFocused}
              selected={dayFilter}
              onSelect={(k) => setDayFilter((d) => (d === k ? null : k))}
            />
          )}
          {dayFilter && (
            <button type="button" className="btn btn-quiet mt-2" onClick={() => setDayFilter(null)}>
              Clear day filter ({formatDay("en", dayFilter)})
            </button>
          )}
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="bst" className="field-label">Status</label>
              <select id="bst" className="field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as BookingStatus | "")}>
                <option value="">All</option>
                {(Object.keys(NEXT) as BookingStatus[]).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="bkind" className="field-label">Hall or rooms</label>
              <select id="bkind" className="field" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as Kind | "")}>
                <option value="">All</option>
                {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
              </select>
            </div>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-5 accent-maroon" checked={paymentsOnly} onChange={(e) => setPaymentsOnly(e.target.checked)} /> Payments to check
            </label>
            <p className="pb-2 text-ink-soft">{shown.length} bookings</p>
          </div>
          <ul className="space-y-3" data-testid="bookings-list">
            {shown.map((b) => (
              <li key={b.id} className="card p-4" data-id={b.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {formatDay("en", b.date, { weekday: "short" })}{isRooms(b) ? "" : `, ${SLOT[b.slot]}`}
                      <span className={`ml-2 inline-block rounded border px-2 align-middle text-[0.85rem] font-semibold ${KIND_STYLE[kindOf(b)]}`} data-testid="booking-where">
                        {isRooms(b) ? "Guest rooms" : b.hall ? HALL_LABEL_EN[b.hall] : b.status === "enquiry" ? "Either hall" : "Hall not chosen"}
                      </span>
                    </p>
                    <p>{b.name}, {b.mobile}</p>
                    <p className="text-ink-soft">{isRooms(b) ? `${stay(b)}, ${b.guests} guests` : `${eventLabelEn(b.eventType)}, ${b.guests} guests`}</p>
                    {b.message && <p className="mt-1 text-[0.95rem] italic text-ink-soft">“{b.message}”</p>}
                    {(b.amountPaise != null || b.advancePaise != null) && (
                      <p className="mt-1 tabular-nums">
                        {b.amountPaise != null && <>Rent {formatINR(b.amountPaise)}</>}
                        {b.advancePaise != null && <>, advance {formatINR(b.advancePaise)}</>}
                        {b.amountPaise != null && <>, balance <strong>{formatINR(Math.max(0, b.amountPaise - (b.advancePaise ?? 0)))}</strong></>}
                      </p>
                    )}
                    {b.adminNote && <p className="mt-1 text-[0.95rem]">Office note: {b.adminNote}</p>}
                  </div>
                  <span className="flex flex-col items-end gap-1">
                    <span className={`rounded border px-2 text-[0.85rem] font-semibold ${STYLE[b.status]}`}>{b.status}</span>
                    {b.status === "tentative" && <HoldNote booking={b} now={now} />}
                  </span>
                </div>
                <AdvancePanel booking={b} report={(kind, text) => setMessage({ kind, text })} explain={(e) => problemText(e, b)} />
                {(
                  <div className="mt-3 flex flex-wrap gap-2">
                    {NEXT[b.status].map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`btn min-h-10 px-3 ${s === "confirmed" ? "btn-primary" : "btn-quiet"}`}
                        onClick={() => change(b, s)}
                        data-action={s}
                      >
                        {ACTION[s]}
                      </button>
                    ))}
                    {(b.status === "enquiry" || b.status === "tentative" || b.status === "confirmed") && (
                      <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={() => setAsking(b)} disabled={!office || b.payments?.some((p) => p.status === "pending")} data-action="ask-advance">
                        {b.advanceDuePaise ? "Change advance" : "Ask for advance"}
                      </button>
                    )}
                    {b.status === "tentative" && (isRooms(b) || b.hall) && (holdDeadline(b) || !isHeld(b, now)) && (
                      <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={() => extend(b)} data-action="extend-hold">
                        {isHeld(b, now) ? "Give more time" : "Hold again"}
                      </button>
                    )}
                    <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={() => setEditing(b)}>Edit details</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Modal open={asking !== null} title="Ask for an advance" onClose={() => setAsking(null)} wide>
        {asking && office && (
          <AskAdvanceForm
            booking={asking}
            rates={office.rates}
            trust={office.trust}
            explain={(e) => problemText(e, asking)}
            onDone={(text) => {
              setAsking(null);
              setMessage({ kind: "ok", text });
            }}
          />
        )}
      </Modal>
      <Modal open={editing !== null} title={editing === "new" ? "Add booking" : "Booking details"} onClose={() => setEditing(null)} wide>
        {editing !== null && (
          <BookingForm
            booking={editing === "new" ? null : editing}
            onDone={(text) => {
              setEditing(null);
              if (text) setMessage({ kind: "ok", text });
            }}
            onError={(text) => setMessage({ kind: "bad", text })}
          />
        )}
      </Modal>
    </div>
  );
}

const holdTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Whether a tentative booking is keeping its slot, and until when. */
function HoldNote({ booking: b, now }: { booking: Booking; now: number }) {
  if (!now) return null;
  const until = holdDeadline(b);
  const held = isHeld(b, now);
  return (
    <span className={`text-right text-[0.85rem] font-semibold ${held ? "text-ink-soft" : "text-error"}`} data-testid="hold-note">
      {!held ? "Hold ended: the slot is open to others" : until ? `On hold until ${holdTime(until)}` : "On hold: payment sent"}
    </span>
  );
}

const rupees = (paise?: number | null) => (paise == null ? "" : String(paise / 100));
const toPaise = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));

/** Office entry for a phone or walk-in booking, or the office fields of an existing one. */
function BookingForm({ booking, onDone, onError }: { booking: Booking | null; onDone: (msg?: string) => void; onError: (msg: string) => void }) {
  const [v, setV] = useState({
    date: booking?.date ?? "",
    slot: (booking?.slot ?? "full") as BookingSlot,
    /** "" while no hall is chosen (an enquiry for either hall). */
    hall: (booking?.hall ?? "") as Hall | "",
    status: (booking?.status ?? "tentative") as BookingStatus,
    name: booking?.name ?? "",
    mobile: booking?.mobile ?? "",
    eventType: booking?.eventType ?? "wedding",
    guests: String(booking?.guests ?? 200),
    rooms: String(booking?.rooms ?? ""),
    nights: String(booking?.nights ?? ""),
    message: booking?.message ?? "",
    adminNote: booking?.adminNote ?? "",
    amount: rupees(booking?.amountPaise),
    advance: rupees(booking?.advancePaise),
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  const rooms = isRooms(v);
  const hall: Hall | null = rooms || !isHall(v.hall) ? null : v.hall;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    const mobile = normaliseMobile(v.mobile);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) return setProblem("Choose a date.");
    if (v.name.trim().length < 2) return setProblem("Enter the name.");
    if (!MOBILE_RE.test(mobile)) return setProblem("Enter a valid 10-digit mobile.");
    const amountPaise = toPaise(v.amount);
    const advancePaise = toPaise(v.advance);
    if ([amountPaise, advancePaise].some((x) => x !== null && (!Number.isFinite(x) || x < 0))) return setProblem("Amounts must be whole rupees.");
    if (!rooms && !hall && (booking?.status ?? v.status) === "confirmed") return setProblem("A confirmed hall booking needs its hall: choose the ground floor or the basement.");
    const count = (x: string, max: number) => (/^\d{1,3}$/.test(x.trim()) && Number(x) >= 1 && Number(x) <= max ? Number(x) : null);
    const stayNumbers = { rooms: count(v.rooms, 500), nights: count(v.nights, MAX_NIGHTS) };
    if (rooms && ((v.rooms.trim() && !stayNumbers.rooms) || (v.nights.trim() && !stayNumbers.nights))) return setProblem(`Enter whole numbers: rooms, and 1 to ${MAX_NIGHTS} nights.`);
    if (rooms && !(stayNumbers.rooms && stayNumbers.nights) && (booking?.status ?? v.status) === "confirmed") return setProblem("A confirmed room booking needs its number of rooms and nights.");
    setBusy(true);
    try {
      const repos = getRepos();
      if (booking) {
        await repos.bookings.updateDetails(booking.id, {
          date: v.date, slot: v.slot, ...(rooms ? stayNumbers : { hall }), adminNote: v.adminNote, amountPaise, advancePaise,
        });
        onDone(`Saved ${v.name}'s booking.`);
      } else {
        await repos.bookings.createAdmin({
          date: v.date, slot: v.slot, hall, status: v.status, name: v.name.trim(), mobile, eventType: v.eventType,
          guests: Number(v.guests) || 0, message: v.message, ...(rooms ? stayNumbers : {}), adminNote: v.adminNote, amountPaise, advancePaise,
        });
        onDone(`Added ${v.name}'s booking for ${formatDay("en", v.date)}.`);
      }
    } catch (err) {
      onError(problemText(err, { date: v.date, slot: v.slot, hall }));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
      {problem && <p role="alert" className="field-error sm:col-span-2">{problem}</p>}
      <Field label="Date" required>{(p) => <input {...p} type="date" className="field" value={v.date} onChange={set("date")} />}</Field>
      {rooms ? (
        <>
          <Field label="Rooms" hint="Guest rooms never block a hall.">{(p) => <input {...p} inputMode="numeric" className="field" value={v.rooms} onChange={set("rooms")} />}</Field>
          <Field label="Nights">{(p) => <input {...p} inputMode="numeric" className="field" value={v.nights} onChange={set("nights")} />}</Field>
        </>
      ) : (
        <>
          <Field label="Slot" required>
            {(p) => <select {...p} className="field" value={v.slot} onChange={set("slot")}>{Object.entries(SLOT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
          </Field>
          {/* Each hall holds its own booking for a date and slot; a booking is confirmed only once it has one. */}
          <Field label="Hall">
            {(p) => (
              <select {...p} className="field" value={v.hall} onChange={set("hall")} data-testid="booking-hall">
                <option value="">Not chosen yet (either hall)</option>
                {HALLS.map((h) => <option key={h} value={h}>{HALL_LABEL_EN[h]}</option>)}
              </select>
            )}
          </Field>
        </>
      )}
      {!booking && (
        <>
          <Field label="Status" required>
            {(p) => (
              <select {...p} className="field" value={v.status} onChange={set("status")}>
                <option value="enquiry">Enquiry</option>
                <option value="tentative">Tentative</option>
                <option value="confirmed">Confirmed</option>
              </select>
            )}
          </Field>
          <Field label="Event">
            {(p) => (
              <select {...p} className="field" value={v.eventType} onChange={set("eventType")}>
                {/* An older free-text entry stays selectable until it is changed. */}
                {!isEventType(v.eventType) && <option value={v.eventType}>{v.eventType}</option>}
                {EVENT_TYPES.map((k) => <option key={k} value={k}>{EVENT_LABEL_EN[k]}</option>)}
              </select>
            )}
          </Field>
          <Field label="Name" required>{(p) => <input {...p} className="field" value={v.name} onChange={set("name")} />}</Field>
          <Field label="Mobile" required>{(p) => <input {...p} type="tel" className="field" value={v.mobile} onChange={set("mobile")} />}</Field>
          <Field label="Guests">{(p) => <input {...p} type="number" min={0} className="field" value={v.guests} onChange={set("guests")} />}</Field>
          <Field label="Their message">{(p) => <input {...p} className="field" value={v.message} onChange={set("message")} />}</Field>
        </>
      )}
      <Field label="Agreed rent (₹)">{(p) => <input {...p} type="number" min={0} inputMode="numeric" className="field" value={v.amount} onChange={set("amount")} />}</Field>
      <Field label="Advance received (₹)">{(p) => <input {...p} type="number" min={0} inputMode="numeric" className="field" value={v.advance} onChange={set("advance")} />}</Field>
      <div className="sm:col-span-2">
        <Field label="Office note (not shown publicly)">{(p) => <textarea {...p} rows={2} className="field" value={v.adminNote} onChange={set("adminNote")} />}</Field>
      </div>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={busy}>Save booking</button>
        {booking && (confirmDelete ? (
          <>
            <button type="button" className="btn btn-primary bg-error" onClick={async () => {
              try {
                await getRepos().bookings.remove(booking.id);
                onDone(`Deleted ${booking.name}'s booking.`);
              } catch (err) {
                setConfirmDelete(false);
                setProblem(problemText(err, booking));
              }
            }}>
              Yes, delete permanently
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setConfirmDelete(false)}>Keep it</button>
          </>
        ) : (
          <button type="button" className="btn btn-quiet text-error" onClick={() => setConfirmDelete(true)}>Delete…</button>
        ))}
      </div>
    </form>
  );
}
