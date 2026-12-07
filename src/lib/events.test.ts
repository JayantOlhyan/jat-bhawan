import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";
import { EVENT_LABEL_EN, EVENT_TYPES, eventKey, eventLabelEn } from "./events";

describe("hall event types", () => {
  it("are the keys the enquiry form offers, with the same English labels", () => {
    expect(Object.keys(en.Enquiry.events)).toEqual([...EVENT_TYPES]);
    expect(Object.keys(hi.Enquiry.events)).toEqual([...EVENT_TYPES]);
    for (const k of EVENT_TYPES) expect(EVENT_LABEL_EN[k]).toBe(en.Enquiry.events[k]);
  });
  it("map labels in either language to the key, and leave other text alone", () => {
    for (const k of EVENT_TYPES) {
      expect(eventKey(k)).toBe(k);
      expect(eventKey(en.Enquiry.events[k])).toBe(k);
      expect(eventKey(` ${hi.Enquiry.events[k]} `)).toBe(k);
    }
    expect(eventKey("Retirement function")).toBe("Retirement function");
    expect(eventLabelEn("bhaat")).toBe("Bhaat ceremony");
    expect(eventLabelEn("Retirement function")).toBe("Retirement function");
  });
});
