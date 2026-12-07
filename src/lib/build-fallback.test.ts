import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { orBuildDefault } = await import("./build-fallback");

const down = () => Promise.reject(new TypeError("fetch failed"));

describe("orBuildDefault", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  it("returns the data when the read works", async () => {
    await expect(orBuildDefault("x", async () => 1, 0)).resolves.toBe(1);
  });
  it("during next build, warns and uses the defaults", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(orBuildDefault("trust settings", down, "seed")).resolves.toBe("seed");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("trust settings could not be read (fetch failed)"));
  });
  it("at run time, throws so a failed re-render keeps the last good page", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    await expect(orBuildDefault("trust settings", down, "seed")).rejects.toThrow("fetch failed");
  });
});
