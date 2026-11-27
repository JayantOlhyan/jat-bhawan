import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("../lib/supabase/server", () => ({ serviceClient: () => { throw new Error("no"); } }));
const { applyOverrides } = await import("./overrides");

describe("applyOverrides", () => {
  const base = { Hall: { lead: "Old", nested: { a: "x" } }, Nav: { home: "Home" } };
  it("replaces existing string leaves for the locale only", () => {
    const out = applyOverrides(base, [{ key: "Hall.lead", body_hi: "नया", body_en: "New" }], "en") as typeof base;
    expect(out.Hall.lead).toBe("New");
    expect(base.Hall.lead).toBe("Old");
    expect((applyOverrides(base, [{ key: "Hall.lead", body_hi: "नया", body_en: "New" }], "hi") as typeof base).Hall.lead).toBe("नया");
  });
  it("ignores unknown keys, objects and blank text", () => {
    const out = applyOverrides(base, [
      { key: "Hall.nested", body_hi: "x", body_en: "x" },
      { key: "Nope.key", body_hi: "x", body_en: "x" },
      { key: "Nav.home", body_hi: "", body_en: "  " },
    ], "en");
    expect(out).toEqual(base);
  });
});
