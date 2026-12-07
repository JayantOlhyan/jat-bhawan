import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock("./supabase/config", () => ({ SUPABASE_URL: "http://sb.test", SUPABASE_PUBLISHABLE_KEY: "pk" }));

const getClaims = vi.fn();
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims } }) }));
const listFactors = vi.fn();
vi.mock("./supabase/server", () => ({ serviceClient: () => ({ auth: { admin: { mfa: { listFactors } } } }) }));

const { getAdminSession, getAdmin } = await import("./admin-auth");
const { adminAccountEmail } = await import("./admin-account");

const claims = (c: Record<string, unknown>) => getClaims.mockResolvedValue({ data: { claims: { sub: "u1", email: "a@x", ...c } }, error: null });
const factors = (f: { factor_type: string; status: string }[]) => listFactors.mockResolvedValue({ data: { factors: f }, error: null });
const admin = { app_metadata: { role: "admin" } };

describe("admin session and 2-step sign-in", () => {
  beforeEach(() => vi.clearAllMocks());

  it("nobody, or a non-admin, is anonymous", async () => {
    getClaims.mockResolvedValue({ data: null, error: new Error("no session") });
    expect(await getAdminSession()).toEqual({ state: "anonymous" });
    claims({ app_metadata: { role: "user" }, aal: "aal1" });
    expect(await getAdminSession()).toEqual({ state: "anonymous" });
  });

  it("no authenticator yet: a password session is enough (and mfa is reported off)", async () => {
    claims({ ...admin, aal: "aal1" });
    factors([{ factor_type: "totp", status: "unverified" }]);
    expect(await getAdminSession()).toMatchObject({ state: "ok", mfa: false });
    expect(await getAdmin()).toEqual({ id: "u1", email: "a@x" });
  });

  it("with a verified authenticator: a password-only (aal1) session still owes the code", async () => {
    claims({ ...admin, aal: "aal1" });
    factors([{ factor_type: "totp", status: "verified" }]);
    expect(await getAdminSession()).toMatchObject({ state: "needs_mfa" });
    expect(await getAdmin()).toBeNull();
  });

  it("an aal2 session is let in without asking Supabase again", async () => {
    claims({ ...admin, aal: "aal2" });
    expect(await getAdminSession()).toMatchObject({ state: "ok", mfa: true });
    expect(listFactors).not.toHaveBeenCalled();
  });

  it("if the factor list can't be read, it fails closed", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    claims({ ...admin, aal: "aal1" });
    listFactors.mockResolvedValue({ data: null, error: new Error("down") });
    expect(await getAdminSession()).toMatchObject({ state: "needs_mfa" });
    log.mockRestore();
  });
});

describe("admin account email", () => {
  it("is required in production and falls back only in development", () => {
    vi.stubEnv("ADMIN_ACCOUNT_EMAIL", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => adminAccountEmail()).toThrow(/ADMIN_ACCOUNT_EMAIL/);
    vi.stubEnv("NODE_ENV", "development");
    expect(adminAccountEmail()).toBe("admin@localhost.test");
    vi.stubEnv("ADMIN_ACCOUNT_EMAIL", "someone@trust.example");
    vi.stubEnv("NODE_ENV", "production");
    expect(adminAccountEmail()).toBe("someone@trust.example");
    vi.unstubAllEnvs();
  });
});
