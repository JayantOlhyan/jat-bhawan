import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rateLimit = vi.fn();
vi.mock("@/lib/abuse/rate-limit", async (orig) => ({ ...(await orig<typeof import("@/lib/abuse/rate-limit")>()), rateLimit }));
vi.mock("@/lib/supabase/server", () => ({ serviceClient: () => ({}) }));
const signInWithPassword = vi.fn();
const signOut = vi.fn();
vi.mock("@/lib/admin-auth", () => ({ sessionClient: async () => ({ auth: { signInWithPassword, signOut } }) }));
vi.stubEnv("ADMIN_ACCOUNT_EMAIL", "admin@trust.example");

const { POST } = await import("./route");

function login(password: string) {
  const body = new FormData();
  body.set("password", password);
  return POST(new Request("http://site.test/api/admin/login", { method: "POST", body, headers: { "x-forwarded-for": "1.2.3.4" } }) as never);
}
const where = (r: Response) => r.headers.get("location");

describe("admin login", () => {
  beforeEach(() => vi.clearAllMocks());

  it("refuses without trying the password while the IP is locked out", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false });
    expect(where(await login("anything"))).toBe("http://site.test/admin/login?error=locked");
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(rateLimit).toHaveBeenCalledWith([expect.objectContaining({ limit: 5, window_seconds: 900 })], { record: false });
  });

  it("a wrong password is counted", async () => {
    rateLimit.mockResolvedValue({ ok: true });
    signInWithPassword.mockResolvedValue({ data: { user: null }, error: new Error("Invalid login credentials") });
    expect(where(await login("wrong"))).toBe("http://site.test/admin/login?error=1");
    expect(rateLimit).toHaveBeenCalledTimes(2);
    expect(rateLimit).toHaveBeenLastCalledWith([expect.objectContaining({ key: expect.stringMatching(/^login:ip:/) })]);
  });

  it("the right password goes to the panel, or to /admin/mfa when an authenticator is set up", async () => {
    rateLimit.mockResolvedValue({ ok: true });
    signInWithPassword.mockResolvedValue({ data: { user: { email: "admin@trust.example", app_metadata: { role: "admin" }, factors: [] } }, error: null });
    expect(where(await login("right"))).toBe("http://site.test/admin");
    signInWithPassword.mockResolvedValue({ data: { user: { email: "admin@trust.example", app_metadata: { role: "admin" }, factors: [{ factor_type: "totp", status: "verified" }] } }, error: null });
    expect(where(await login("right"))).toBe("http://site.test/admin/mfa");
    expect(rateLimit).toHaveBeenCalledTimes(2); // only the two checks, no failures recorded
    expect(signInWithPassword).toHaveBeenLastCalledWith({ email: "admin@trust.example", password: "right" });
  });

  it("a user with the admin role but another address is signed out again", async () => {
    rateLimit.mockResolvedValue({ ok: true });
    signInWithPassword.mockResolvedValue({ data: { user: { email: "old@trust.example", app_metadata: { role: "admin" }, factors: [] } }, error: null });
    expect(where(await login("right"))).toBe("http://site.test/admin/login?error=1");
  });
});
