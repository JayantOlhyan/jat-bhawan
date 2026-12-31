"use client";

import { useLocale, useTranslations } from "next-intl";
import { slotState } from "@/lib/calendar";
import type { PublicBookingDay } from "@/lib/data/repos";
import type { BookingSlot, Hall } from "@/lib/data/types";
import { formatDate, type AppLocale } from "@/lib/format";
import { HALLS } from "@/lib/halls";

const SLOTS: BookingSlot[] = ["morning", "evening", "full"];
const STYLE = {
  free: "border-grey-line bg-ivory text-ink hover:border-maroon",
  held: "border-2 border-brass bg-ivory text-ink",
  booked: "border-line bg-sand text-muted",
} as const;

export type SlotPick = { hall: Hall; slot: BookingSlot };

/**
 * One day's slots, like a seat map: a row per hall, a tile per slot. A free tile
 * can be held; one on hold can be picked to wait for it; a booked one is off.
 * Native radios, so the arrow keys and screen readers work as usual.
 */
export function SlotBoard({ entries, picked, onPick, legend }: { entries: PublicBookingDay[]; picked: SlotPick | null; onPick: (p: SlotPick) => void; legend: string }) {
  const t = useTranslations("Slots");
  const tc = useTranslations("Calendar");
  const locale = useLocale() as AppLocale;
  const time = (iso: string) => formatDate(locale, iso, { day: "numeric", month: "short", year: undefined, hour: "numeric", minute: "2-digit" });

  return (
    <fieldset data-testid="slot-board">
      <legend className="field-label">{legend}</legend>
      <div className="mt-(--space-xs) space-y-(--space-md)">
        {HALLS.map((hall) => (
          <div key={hall}>
            <p className="font-semibold text-maroon" id={`board-${hall}`}>{tc(`halls.${hall}`)}</p>
            <div role="group" aria-labelledby={`board-${hall}`} className="mt-(--space-2xs) grid grid-cols-3 gap-(--space-xs)">
              {SLOTS.map((slot) => {
                const s = slotState(entries, hall, slot);
                const on = picked?.hall === hall && picked.slot === slot;
                return (
                  <label
                    key={slot}
                    data-slot={`${hall}-${slot}`}
                    data-state={s.state}
                    className={`press flex min-h-20 flex-col items-center justify-center rounded-(--radius-card) border px-1 py-2 text-center leading-snug has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-maroon ${
                      on ? "border-maroon bg-maroon text-ivory" : STYLE[s.state]
                    } ${s.state === "booked" ? "cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <input type="radio" name="hall-slot" className="sr-only" disabled={s.state === "booked"} checked={on} onChange={() => onPick({ hall, slot })} />
                    <span className="font-semibold">{tc(`slots.${slot}`)}</span>
                    <span className="text-[0.85rem]">
                      {s.state === "held" ? (s.until ? t("heldUntil", { time: time(s.until) }) : t("held")) : t(s.state)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
