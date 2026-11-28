import { describe, expect, it } from "vitest";
import { indianE164, real } from "./real";

describe("real", () => {
  it("drops seed placeholders", () => {
    expect(real("98XXXXXX00")).toBeUndefined();
    expect(real("office@example.org")).toBeUndefined();
    expect(real("[Address: placeholder], Najafgarh")).toBeUndefined();
    expect(real("[प्लेसहोल्डर] पता")).toBeUndefined();
    expect(real("")).toBeUndefined();
  });
  it("keeps real values", () => {
    expect(real("office@jatbhawan.org")).toBe("office@jatbhawan.org");
  });
});

describe("indianE164", () => {
  it("formats 10-digit numbers with or without prefixes", () => {
    expect(indianE164("98765 43210")).toBe("+919876543210");
    expect(indianE164("+91 98765-43210")).toBe("+919876543210");
    expect(indianE164("09876543210")).toBe("+919876543210");
  });
  it("rejects placeholders and wrong lengths", () => {
    expect(indianE164("98XXXXXX00")).toBeUndefined();
    expect(indianE164("12345")).toBeUndefined();
    expect(indianE164(undefined)).toBeUndefined();
  });
});
