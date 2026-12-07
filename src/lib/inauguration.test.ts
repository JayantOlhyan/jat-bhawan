import { describe, expect, it } from "vitest";
import { inaugurationPassed } from "./inauguration";

describe("inaugurationPassed (IST)", () => {
  it("is false up to the end of 13 Dec in India", () => {
    expect(inaugurationPassed("2026-12-13", new Date("2026-12-12T12:00:00Z"))).toBe(false);
    expect(inaugurationPassed("2026-12-13", new Date("2026-12-13T18:29:59Z"))).toBe(false); // 23:59:59 IST
  });
  it("is true from midnight IST on 14 Dec", () => {
    expect(inaugurationPassed("2026-12-13", new Date("2026-12-13T18:30:00Z"))).toBe(true); // 00:00 IST
  });
  it("keeps the line when the date can't be read", () => {
    expect(inaugurationPassed("13 December", new Date("2030-01-01"))).toBe(false);
  });
});
