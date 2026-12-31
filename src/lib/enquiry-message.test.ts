import { describe, expect, it } from "vitest";
import { enquiryMessage } from "./enquiry-message";
import { whatsappLink } from "./format";

describe("enquiryMessage", () => {
  it("puts each answer on its own line, in order", () => {
    expect(enquiryMessage("Room enquiry", [["Name", "Ram Singh"], ["Rooms", 2]])).toBe("*Room enquiry*\n\nName: Ram Singh\nRooms: 2");
  });
  it("leaves out empty answers", () => {
    expect(enquiryMessage("Hall", [["Name", "Ram"], ["Message", "  "], ["Hall", null]])).toBe("*Hall*\n\nName: Ram");
  });
  it("survives the wa.me link: Hindi, line breaks, & and #", () => {
    const text = enquiryMessage("हॉल", [["संदेश", "DJ & हलवाई #1\nधन्यवाद"]]);
    const url = new URL(whatsappLink(text, "9990029999"));
    expect(url.pathname).toBe("/919990029999");
    expect(url.searchParams.get("text")).toBe(text);
  });
});
