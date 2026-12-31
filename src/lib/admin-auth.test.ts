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
const { adminAccountEmail, adminGoogleEmails, isAdminClaims } = await import("./admin-account");

const PASSWORD_ACCOUNT = "admin@localhost.test"; // the development fallback
const OFFICE = "jaatsabhanajafgarh@gmail.com";
const claims = (c: Record<string, unknown>) => getClaims.mockResolvedValue({ data: { claims: { sub: "u1", email: PASSWORD_ACCOUNT, ...c } }, error: null });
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
    expect(await getAdmin()).toEqual({ id: "u1", email: PASSWORD_ACCOUNT });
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

describe("the two admin accounts", () => {
  beforeEach(() => vi.clearAllMocks());

  it("the trust's Google address with the admin role is let in, whatever the letter case", async () => {
    claims({ ...admin, email: "JaatSabhaNajafgarh@Gmail.com", aal: "aal1" });
    factors([]);
    expect(await getAdminSession()).toMatchObject({ state: "ok" });
  });

  it("either address without the role is refused (the Google callback has not marked it yet)", async () => {
    claims({ email: OFFICE, app_metadata: {}, aal: "aal1" });
    expect(await getAdminSession()).toEqual({ state: "anonymous" });
  });

  it("any other address is refused, even one marked admin", async () => {
    claims({ ...admin, email: "someone@gmail.com", aal: "aal2" });
    expect(await getAdminSession()).toEqual({ state: "anonymous" });
  });

  it("ADMIN_GOOGLE_EMAIL replaces the Google address; production without ADMIN_ACCOUNT_EMAIL has no password account", () => {
    expect(adminGoogleEmails()).toEqual([OFFICE]);
    vi.stubEnv("ADMIN_GOOGLE_EMAIL", " Other@Example.com ");
    expect(isAdminClaims({ ...admin, email: OFFICE })).toBe(false);
    expect(isAdminClaims({ ...admin, email: "other@example.com" })).toBe(true);
    vi.stubEnv("ADMIN_GOOGLE_EMAIL", "one@example.com, Two@example.com,");
    expect(adminGoogleEmails()).toEqual(["one@example.com", "two@example.com"]);
    expect(isAdminClaims({ ...admin, email: "two@example.com" })).toBe(true);
    expect(isAdminClaims({ ...admin, email: "" })).toBe(false);
    vi.stubEnv("ADMIN_ACCOUNT_EMAIL", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(isAdminClaims({ ...admin, email: PASSWORD_ACCOUNT })).toBe(false);
    vi.unstubAllEnvs();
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
