import { describe, expect, it } from "vitest";
import { rateLimited, sniffImage } from "./upload";

describe("sniffImage", () => {
  it("recognises real image headers and rejects others", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("png");
    expect(sniffImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
  });
});

describe("rateLimited", () => {
  it("allows up to max per window", () => {
    const k = `t-${Math.random()}`;
    expect([1, 2, 3].map(() => rateLimited(k, 2, 60_000))).toEqual([false, false, true]);
  });
});
