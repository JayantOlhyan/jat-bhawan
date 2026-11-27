"use client";

import { useEffect, useState } from "react";
import { HallCalendar } from "@/components/hall/HallCalendar";
import { todayKeyIST } from "@/lib/calendar";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import { BookingConflictError, type PublicBookingDay } from "@/lib/data/repos";
import type { Booking, BookingSlot, BookingStatus, Resource } from "@/lib/data/types";
import { formatINR } from "@/lib/money";
import { Modal } from "@/components/ui/Modal";
import { formatDay } from "@/lib/format";

const NEXT: Record<BookingStatus, BookingStatus[]> = {
  enquiry: ["tentative", "confirmed", "rejected"],
  tentative: ["confirmed", "rejected", "cancelled"],
  confirmed: ["cancelled"],
  hold: ["confirmed", "cancelled"],
  rejected: [],
  cancelled: [],
  expired: [],
};
const STYLE: Record<BookingStatus, string> = {
  enquiry: "bg-sand text-ink border-line",
  tentative: "bg-warn-tint text-warn border-warn",
  confirmed: "bg-success-tint text-success border-success",
  rejected: "bg-error-tint text-error border-error",
  cancelled: "bg-ink text-ivory border-ink",
  hold: "bg-warn-tint text-warn border-warn",
  expired: "bg-sand text-ink-soft border-line",
};
const SLOT = { full: "Full day", morning: "Morning", evening: "Evening", night: "Night" } as const;
const ACTION: Record<BookingStatus, string> = { enquiry: "", tentative: "Mark tentative", confirmed: "Confirm", rejected: "Reject", cancelled: "Cancel", hold: "", expired: "" };

export function BookingsAdmin() {
  const bookings = useLiveQuery<Booking[] | null>((r) => r.bookings.list(), [], ["bookings"], null);
  const resources = useLiveQuery<Resource[]>((r) => r.resources.list(), [], ["resources"], []);
  const [resourceFilter, setResourceFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const resName = (id?: string) => resources.find((r) => r.id === id)?.nameEn ?? "Hall";
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "">("");
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [view, setView] = useState<{ year: number; month: number } | null>(null);
  const [focused, setFocused] = useState("");
  useEffect(() => {
    const k = todayKeyIST();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser clock after hydration
    setToday(k);
    setView({ year: Number(k.slice(0, 4)), month: Number(k.slice(5, 7)) - 1 });
    setFocused(k);
  }, []);

  const change = async (b: Booking, status: BookingStatus) => {
    try {
      await getRepos().bookings.setStatus(b.id, status);
      setMessage({ kind: "ok", text: `${b.name} — ${formatDay("en", b.date)} (${SLOT[b.slot]}) is now ${status}.` });
    } catch (e) {
      setMessage({
        kind: "bad",
        text: e instanceof BookingConflictError ? `Cannot confirm: ${formatDay("en", b.date)} (${SLOT[b.slot]}) is already confirmed for another booking.` : String(e),
      });
    }
  };

  if (!bookings) return <p className="text-ink-soft">Loading…</p>;
  const inResource = (b: Booking) => !resourceFilter || b.resourceId === resourceFilter;
  const calendarEntries: PublicBookingDay[] = bookings
    .filter((b) => (b.status === "confirmed" || b.status === "tentative") && inResource(b))
    .flatMap((b) => {
      // One calendar entry per day so multi-night room bookings show on every night.
      const out: PublicBookingDay[] = [];
      for (let d = b.date; d <= (b.dateTo ?? b.date); d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) {
        out.push({ date: d, slot: b.slot === "night" ? "full" : b.slot, status: b.status as "confirmed" | "tentative" });
      }
      return out;
    });
  const shown = bookings.filter((b) => (!statusFilter || b.status === statusFilter) && inResource(b) && (!dayFilter || (b.date <= dayFilter && (b.dateTo ?? b.date) >= dayFilter)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">Bookings</h1>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)} disabled={!resources.length}>New booking (walk-in / phone)</button>
      </div>
      <Modal open={creating} title="New booking" onClose={() => setCreating(false)} wide>
        {creating && <NewBookingForm resources={resources} onDone={(text) => { setCreating(false); if (text) setMessage({ kind: "ok", text }); }} />}
      </Modal>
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
              <label htmlFor="bres" className="field-label">Hall / room</label>
              <select id="bres" className="field" value={resourceFilter} onChange={(e) => setResourceFilter(e.target.value)}>
                <option value="">All</option>
                {resources.map((r) => <option key={r.id} value={r.id}>{r.nameEn}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="bst" className="field-label">Status</label>
              <select id="bst" className="field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as BookingStatus | "")}>
                <option value="">All</option>
                {(Object.keys(NEXT) as BookingStatus[]).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <p className="pb-2 text-ink-soft">{shown.length} bookings</p>
          </div>
          <ul className="space-y-3" data-testid="bookings-list">
            {shown.map((b) => (
              <li key={b.id} className="card p-4" data-id={b.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[0.85rem] text-ink-soft">{b.bookingNo ?? "—"} · {resName(b.resourceId)}</p>
                    <p className="font-semibold">
                      {formatDay("en", b.date, { weekday: "short" })}
                      {b.dateTo && b.dateTo !== b.date ? ` → ${formatDay("en", b.dateTo, { weekday: "short" })}` : ""}, {SLOT[b.slot]}
                      {(b.units ?? 1) > 1 ? ` · ${b.units} rooms` : ""}
                    </p>
                    <p>{b.name}, <a href={`tel:${b.mobile}`}>{b.mobile}</a>{b.email ? `, ${b.email}` : ""}</p>
                    <p className="text-ink-soft">{[b.eventType, b.guests ? `${b.guests} guests` : ""].filter(Boolean).join(", ")}</p>
                    {!!b.totalPaise && <p className="tabular-nums">Total {formatINR(b.totalPaise)} · advance {formatINR(b.advancePaise ?? 0)}</p>}
                    {b.message && <p className="mt-1 text-[0.95rem] italic text-ink-soft">“{b.message}”</p>}
                    <NoteEditor booking={b} />
                    {b.status !== "enquiry" && <a className="mt-1 inline-block text-[0.95rem]" href={`/api/pdf/booking/${b.id}`} target="_blank" rel="noopener">Confirmation PDF</a>}
                  </div>
                  <span className={`rounded border px-2 text-[0.85rem] font-semibold ${STYLE[b.status]}`}>{b.status}</span>
                </div>
                {NEXT[b.status].length > 0 && (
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
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function NoteEditor({ booking }: { booking: Booking }) {
  const [note, setNote] = useState(booking.adminNote ?? "");
  const [saved, setSaved] = useState(false);
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      <label className="sr-only" htmlFor={`note-${booking.id}`}>Office note</label>
      <input id={`note-${booking.id}`} className="field min-h-10 max-w-md flex-1" placeholder="Office note (advance received, etc.)" value={note} onChange={(e) => { setNote(e.target.value); setSaved(false); }} />
      {note !== (booking.adminNote ?? "") && (
        <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={async () => { await getRepos().bookings.setNote(booking.id, note); setSaved(true); }}>Save note</button>
      )}
      {saved && <span role="status" className="text-success">Saved</span>}
    </div>
  );
}

function NewBookingForm({ resources, onDone }: { resources: Resource[]; onDone: (message?: string) => void }) {
  const [resourceId, setResourceId] = useState(resources[0]?.id ?? "");
  const res = resources.find((r) => r.id === resourceId);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [slot, setSlot] = useState<BookingSlot>(res?.kind === "room" ? "night" : "full");
  const [units, setUnits] = useState(1);
  const [status, setStatus] = useState<BookingStatus>("confirmed");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [eventType, setEventType] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!res || !dateFrom || name.trim().length < 2 || mobile.replace(/\D/g, "").length < 10) return setError("Fill in hall/room, date, name and a 10-digit mobile.");
    setBusy(true);
    setError(null);
    try {
      const b = await getRepos().bookings.createAdmin({
        resourceId: res.id, dateFrom, dateTo: res.kind === "hall" ? dateFrom : dateTo || dateFrom, slot: res.kind === "room" ? "night" : slot,
        units: res.kind === "room" ? units : 1, name: name.trim(), mobile: mobile.trim(), eventType: eventType.trim() || undefined, status, adminNote: note.trim() || undefined,
      });
      onDone(`Booking ${b.bookingNo ?? ""} saved for ${b.name}.`);
    } catch (err) {
      setError(err instanceof BookingConflictError ? "Those dates are already taken for this hall/room." : err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {error && <p role="alert" className="rounded-md border border-error bg-error-tint p-3 text-error sm:col-span-2">{error}</p>}
      <div><label htmlFor="nb-res" className="field-label">Hall / room</label>
        <select id="nb-res" className="field" value={resourceId} onChange={(e) => { setResourceId(e.target.value); const r = resources.find((x) => x.id === e.target.value); setSlot(r?.kind === "room" ? "night" : "full"); setUnits(1); }}>
          {resources.map((r) => <option key={r.id} value={r.id}>{r.nameEn}</option>)}
        </select></div>
      <div><label htmlFor="nb-status" className="field-label">Status</label>
        <select id="nb-status" className="field" value={status} onChange={(e) => setStatus(e.target.value as BookingStatus)}>
          <option value="confirmed">Confirmed (advance received)</option><option value="tentative">Tentative (hold the date)</option><option value="enquiry">Enquiry only</option>
        </select></div>
      <div><label htmlFor="nb-from" className="field-label">{res?.kind === "room" ? "First night" : "Date"}</label>
        <input id="nb-from" type="date" className="field" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></div>
      {res?.kind === "room" ? (
        <div><label htmlFor="nb-to" className="field-label">Last night</label>
          <input id="nb-to" type="date" className="field" min={dateFrom} value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></div>
      ) : (
        <div><label htmlFor="nb-slot" className="field-label">Slot</label>
          <select id="nb-slot" className="field" value={slot} onChange={(e) => setSlot(e.target.value as BookingSlot)}>
            <option value="full">Full day</option><option value="morning">Morning</option><option value="evening">Evening</option>
          </select></div>
      )}
      {res?.kind === "room" && (
        <div><label htmlFor="nb-units" className="field-label">Rooms</label>
          <input id="nb-units" type="number" min={1} max={res.units} className="field" value={units} onChange={(e) => setUnits(Number(e.target.value))} /></div>
      )}
      <div><label htmlFor="nb-name" className="field-label">Name</label><input id="nb-name" className="field" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div><label htmlFor="nb-mobile" className="field-label">Mobile</label><input id="nb-mobile" type="tel" className="field" value={mobile} onChange={(e) => setMobile(e.target.value)} /></div>
      <div><label htmlFor="nb-event" className="field-label">Event / purpose</label><input id="nb-event" className="field" value={eventType} onChange={(e) => setEventType(e.target.value)} /></div>
      <div className="sm:col-span-2"><label htmlFor="nb-note" className="field-label">Office note</label><input id="nb-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save booking"}</button>
        <button type="button" className="btn btn-quiet" onClick={() => onDone()}>Cancel</button>
      </div>
    </form>
  );
}
