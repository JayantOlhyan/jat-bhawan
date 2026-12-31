import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";
import { dayStatus, freeHalls, slotState, slotTaken } from "./calendar";
import type { PublicBookingDay } from "./data/repos";
import { HALL_LABEL_EN, HALLS } from "./halls";

const D = "2027-01-10";
const conf = (slot: PublicBookingDay["slot"], hall: PublicBookingDay["hall"]): PublicBookingDay => ({ date: D, slot, hall, status: "confirmed" });
const tent = (slot: PublicBookingDay["slot"], hall: PublicBookingDay["hall"]): PublicBookingDay => ({ date: D, slot, hall, status: "tentative" });

describe("two halls on the calendar", () => {
  it("a day is booked only when both halls are taken for the whole day", () => {
    expect(dayStatus([])).toBe("available");
    expect(dayStatus([conf("full", "ground")])).toBe("partial");
    expect(dayStatus([conf("full", "ground"), conf("full", "basement")])).toBe("booked");
    expect(dayStatus([conf("full", "ground"), conf("morning", "basement")])).toBe("partial");
    expect(dayStatus([conf("full", "ground"), conf("morning", "basement"), conf("evening", "basement")])).toBe("booked");
    // Morning in both halls, evening free in both.
    expect(dayStatus([conf("morning", "ground"), conf("morning", "basement")])).toBe("partial");
  });

  it("a hold takes its slot; the day says on hold when only holds are in the way", () => {
    expect(dayStatus([tent("full", "ground")])).toBe("tentative");
    expect(dayStatus([tent("full", null)])).toBe("tentative");
    // Nothing is free, but the basement may come free again.
    expect(dayStatus([tent("full", "basement"), conf("full", "ground")])).toBe("tentative");
    // The basement evening is still free.
    expect(dayStatus([tent("morning", "basement"), conf("full", "ground")])).toBe("partial");
    expect(slotTaken([tent("full", "ground"), tent("full", "basement")], "full")).toBe(true);
    expect(freeHalls([tent("evening", "ground")], "evening")).toEqual(["basement"]);
  });

  it("each hall and slot is free, on hold until every hold in its way ends, or booked", () => {
    const hold = (slot: PublicBookingDay["slot"], holdUntil: string | null) => ({ ...tent(slot, "ground"), holdUntil });
    const day = [hold("morning", "2027-01-02T10:00:00.000Z"), hold("evening", "2027-01-03T10:00:00.000Z"), conf("evening", "basement")];
    expect(slotState(day, "ground", "morning")).toEqual({ state: "held", until: "2027-01-02T10:00:00.000Z" });
    expect(slotState(day, "ground", "full")).toEqual({ state: "held", until: "2027-01-03T10:00:00.000Z" });
    expect(slotState(day, "basement", "morning")).toEqual({ state: "free" });
    expect(slotState(day, "basement", "full")).toEqual({ state: "booked" });
    // A payment is being checked: no known end.
    expect(slotState([hold("full", null), day[0]], "ground", "morning")).toEqual({ state: "held", until: null });
  });

  it("a slot is taken for either hall only when both are taken; for one hall when that hall is", () => {
    const day = [conf("evening", "ground")];
    expect(freeHalls(day, "evening")).toEqual(["basement"]);
    expect(freeHalls(day, "morning")).toEqual(["ground", "basement"]);
    expect(freeHalls(day, "full")).toEqual(["basement"]);
    expect(slotTaken(day, "evening")).toBe(false);
    expect(slotTaken(day, "evening", "ground")).toBe(true);
    expect(slotTaken(day, "evening", "basement")).toBe(false);
    expect(slotTaken(day, "morning", "ground")).toBe(false);
    expect(slotTaken(day, "full", "ground")).toBe(true);

    const both = [conf("evening", "ground"), conf("morning", "basement")];
    // Each half still has a hall free, but no hall is free all day.
    expect(slotTaken(both, "morning")).toBe(false);
    expect(slotTaken(both, "evening")).toBe(false);
    expect(slotTaken(both, "full")).toBe(true);
  });

  it("a confirmed booking with no hall (from before halls) holds both, as the database does", () => {
    expect(dayStatus([conf("full", null)])).toBe("booked");
    expect(slotTaken([conf("evening", null)], "evening", "basement")).toBe(true);
    expect(slotTaken([conf("evening", null)], "morning")).toBe(false);
  });
});

describe("hall labels", () => {
  it("are the same keys in both languages, with the admin's English labels", () => {
    expect(Object.keys(en.Calendar.halls)).toEqual([...HALLS]);
    expect(Object.keys(hi.Calendar.halls)).toEqual([...HALLS]);
    for (const h of HALLS) expect(HALL_LABEL_EN[h]).toBe(en.Calendar.halls[h]);
  });
  it("the enquiry form's hall messages exist in Hindi and English with the same placeholders", () => {
    for (const k of ["hall", "hallEither", "hallTaken", "unavailable", "hallUnavailable", "onlyHallFree"] as const) {
      expect(typeof en.Enquiry[k]).toBe("string");
      expect(typeof hi.Enquiry[k]).toBe("string");
      expect(hi.Enquiry[k].match(/\{\w+\}/g)).toEqual(en.Enquiry[k].match(/\{\w+\}/g));
    }
    expect(typeof hi.Calendar.hallsNote).toBe("string");
  });
});
