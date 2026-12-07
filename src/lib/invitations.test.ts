import { describe, expect, it } from "vitest";
import { fromIstInput, invitationInputSchema, isInviteSlug, slugify, toIstInput } from "./invitations";

const base = {
  slug: "bhawan-inauguration", titleHi: "शीर्षक", titleEn: "Title", bodyHi: "", bodyEn: "",
  eventAt: "2026-12-13T05:00:00.000Z", venueHi: "", venueEn: "", isPublished: false,
};

describe("invitations", () => {
  it("slugify makes a web address part from English text", () => {
    expect(slugify("Bhawan Inauguration 2026!")).toBe("bhawan-inauguration-2026");
    expect(slugify("  --Hello   World-- ")).toBe("hello-world");
    expect(slugify("भवन उद्घाटन")).toBe("");
    expect(slugify("a".repeat(59) + " b c")).toBe("a".repeat(59));
  });

  it("isInviteSlug matches the database check", () => {
    expect(isInviteSlug("bhawan-inauguration")).toBe(true);
    expect(isInviteSlug("ab")).toBe(false);
    expect(isInviteSlug("a".repeat(61))).toBe(false);
    expect(isInviteSlug("Bhawan")).toBe(false);
    expect(isInviteSlug("-abc")).toBe(false);
    expect(isInviteSlug("a--b")).toBe(false);
    expect(isInviteSlug("../x")).toBe(false);
  });

  it("IST input round-trips", () => {
    expect(fromIstInput("2026-12-13T10:30")).toBe("2026-12-13T05:00:00.000Z");
    expect(toIstInput("2026-12-13T05:00:00.000Z")).toBe("2026-12-13T10:30");
  });

  it("the schema trims, drops empty links and refuses bad ones", () => {
    const ok = invitationInputSchema.parse({ ...base, titleEn: "  Title  ", mapUrl: "", cover: "" });
    expect(ok.titleEn).toBe("Title");
    expect(ok.mapUrl).toBeUndefined();
    expect(ok.cover).toBeUndefined();
    expect(invitationInputSchema.safeParse({ ...base, mapUrl: "http://maps.example" }).success).toBe(false);
    expect(invitationInputSchema.safeParse({ ...base, mapUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(invitationInputSchema.safeParse({ ...base, cover: "javascript:alert(1)" }).success).toBe(false);
    expect(invitationInputSchema.safeParse({ ...base, titleHi: " " }).success).toBe(false);
    expect(invitationInputSchema.safeParse({ ...base, slug: "Bad Slug" }).success).toBe(false);
    expect(invitationInputSchema.safeParse({ ...base, eventAt: "not a date" }).success).toBe(false);
    expect(invitationInputSchema.safeParse({ ...base, bodyEn: "x".repeat(4001) }).success).toBe(false);
  });
});
