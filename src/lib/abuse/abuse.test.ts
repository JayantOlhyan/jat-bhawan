import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
vi.mock("../supabase/server", () => ({ serviceClient: () => ({ rpc }) }));

const { clientIp, limitKey, publicRules, rateLimit, PUBLIC_LIMITS } = await import("./rate-limit");
const { judgeFormGuard, MIN_FILL_MS } = await import("./form-guard");

describe("rate limiter", () => {
  it("limits 5 per IP per 10 minutes and 20 per mobile per day", () => {
    expect(PUBLIC_LIMITS).toEqual({ ip: { limit: 5, windowSeconds: 600 }, mobile: { limit: 20, windowSeconds: 86400 } });
    const rules = publicRules("enquiry", "1.2.3.4", "9876543210");
    expect(rules.map((r) => [r.limit, r.window_seconds])).toEqual([[5, 600], [20, 86400]]);
    expect(publicRules("donate", "1.2.3.4")).toHaveLength(1);
  });

  it("hashes keys per action, never storing the raw value", () => {
    const k = limitKey("enquiry", "ip", "1.2.3.4");
    expect(k).toMatch(/^enquiry:ip:[0-9a-f]{32}$/);
    expect(k).not.toContain("1.2.3.4");
    expect(limitKey("donate", "ip", "1.2.3.4")).toMatch(/^donate:ip:/);
    expect(limitKey("enquiry", "ip", "1.2.3.5")).not.toBe(k);
    expect(limitKey("enquiry", "ip", "1.2.3.4")).toBe(k);
  });

  it("reads the client IP from Netlify's header, then X-Forwarded-For", () => {
    expect(clientIp(new Headers({ "x-nf-client-connection-ip": "5.6.7.8", "x-forwarded-for": "1.1.1.1" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("refuses when the database names a key over its limit, allows when it returns null", async () => {
    rpc.mockResolvedValueOnce({ data: "enquiry:ip:abc", error: null });
    expect(await rateLimit(publicRules("enquiry", "1.2.3.4"))).toEqual({ ok: false });
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await rateLimit(publicRules("enquiry", "1.2.3.4"))).toEqual({ ok: true });
    expect(rpc).toHaveBeenLastCalledWith("rate_limit", { p_rules: expect.any(Array), p_record: true });
  });

  it("fails open when the limiter is down", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValueOnce({ data: null, error: { message: "function rate_limit does not exist" } });
    expect(await rateLimit(publicRules("donate", "1.2.3.4"))).toEqual({ ok: true });
    rpc.mockRejectedValueOnce(new Error("fetch failed"));
    expect(await rateLimit(publicRules("donate", "1.2.3.4"))).toEqual({ ok: true });
    log.mockRestore();
  });
});

describe("form guard", () => {
  const now = 1_000_000;
  it("passes a person: empty honeypot, 3 s or more", () => {
    expect(judgeFormGuard({ website: "", startedAt: now - MIN_FILL_MS }, now)).toBe("ok");
    expect(judgeFormGuard(undefined, now)).toBe("ok");
  });
  it("catches a filled honeypot or a submit under 3 s", () => {
    expect(judgeFormGuard({ website: "http://spam", startedAt: now - 10_000 }, now)).toBe("bot");
    expect(judgeFormGuard({ website: "", startedAt: now - 500 }, now)).toBe("bot");
    expect(judgeFormGuard({ startedAt: "soon" }, now)).toBe("bot");
  });
});
