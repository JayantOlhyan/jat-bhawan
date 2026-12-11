import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const exchangeCodeForSession = vi.fn();
const signOut = vi.fn();
const refreshSession = vi.fn();
vi.mock("@/lib/admin-auth", () => ({ sessionClient: async () => ({ auth: { exchangeCodeForSession, signOut, refreshSession } }) }));
const deleteUser = vi.fn();
const updateUserById = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ serviceClient: () => ({ auth: { admin: { deleteUser, updateUserById } } }) }));

const { GET } = await import("./route");

const OFFICE = "jaatsabhanajafgarh@gmail.com";
const call = (query: string) => GET(new Request(`http://site.test/api/admin/callback${query}`) as never);
const where = (res: Response) => res.headers.get("location");
const googleUser = (email: string, extra: Record<string, unknown> = {}) => ({
  id: "u1",
  email,
  app_metadata: {},
  identities: [{ provider: "google", identity_data: { email, email_verified: true } }],
  ...extra,
});
const signedInAs = (user: unknown) => exchangeCodeForSession.mockResolvedValue({ data: { user }, error: null });

describe("Google sign-in callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateUserById.mockResolvedValue({ error: null });
    refreshSession.mockResolvedValue({ error: null });
    deleteUser.mockResolvedValue({ error: null });
  });

  it("no code: cancelled on Google, or a failure", async () => {
    expect(where(await call("?error=access_denied"))).toBe("http://site.test/admin/login?error=cancelled");
    expect(where(await call(""))).toBe("http://site.test/admin/login?error=google");
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("a bad code goes back to the sign-in page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    exchangeCodeForSession.mockResolvedValue({ data: { user: null }, error: new Error("bad code") });
    expect(where(await call("?code=x"))).toBe("http://site.test/admin/login?error=google");
  });

  it("another Google account is signed out and its stray user deleted", async () => {
    signedInAs(googleUser("someone@gmail.com"));
    expect(where(await call("?code=x"))).toBe("http://site.test/admin/login?error=not_allowed");
    expect(signOut).toHaveBeenCalled();
    expect(deleteUser).toHaveBeenCalledWith("u1");
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("the trust's address without a Google identity (e.g. an email sign-up) is refused", async () => {
    signedInAs({ ...googleUser(OFFICE), identities: [{ provider: "email", identity_data: { email: OFFICE } }] });
    expect(where(await call("?code=x"))).toBe("http://site.test/admin/login?error=not_allowed");
    expect(signOut).toHaveBeenCalled();
  });

  it("first sign-in of the trust's account: marked admin, session refreshed, into the panel", async () => {
    signedInAs(googleUser(OFFICE));
    expect(where(await call("?code=x"))).toBe("http://site.test/admin");
    expect(updateUserById).toHaveBeenCalledWith("u1", { app_metadata: { role: "admin" } });
    expect(refreshSession).toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("later sign-ins go straight in", async () => {
    signedInAs(googleUser(OFFICE, { app_metadata: { role: "admin" } }));
    expect(where(await call("?code=x"))).toBe("http://site.test/admin");
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("if the role can't be saved, it signs out rather than leave a half session", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    signedInAs(googleUser(OFFICE));
    updateUserById.mockResolvedValue({ error: new Error("down") });
    expect(where(await call("?code=x"))).toBe("http://site.test/admin/login?error=google");
    expect(signOut).toHaveBeenCalled();
  });
});
