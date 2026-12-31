import { expect, test, type Page } from "@playwright/test";
import { db, clearRateLimits, setTrust, WRITES, writeSkip } from "./db";

const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "";

const ROUTES = [
  "", "/donate", "/donate/success", "/donors", "/gallery", "/news", "/members",
  "/committee", "/hall", "/rooms", "/about", "/contact", "/privacy", "/terms", "/refund",
];

/**
 * These tests create donations and bookings. The app now runs on the live Supabase project, so
 * they would put test donors on the real wall: they run only against a throwaway database, with
 * E2E_ALLOW_WRITES=1 (and E2E_ADMIN_PASSWORD for the admin ones).
 */
// The gateway flows below need manual UPI off (/donate reads it on every request).
test.beforeAll(async () => {
  if (WRITES) {
    await setTrust({ upi_manual: false });
    await clearRateLimits();
  }
});

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

for (const locale of ["hi", "en"]) {
  for (const route of ROUTES) {
    test(`GET /${locale}${route} is 200 with no console errors`, async ({ page }) => {
      const errors = trackErrors(page);
      const res = await page.goto(`/${locale}${route}?sim=0`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });
  }
}

test("robots.txt disallows everything and pages are noindex", async ({ page, request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \//);
  await page.goto("/hi?sim=0");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("language switcher keeps the current page and query", async ({ page }) => {
  await page.goto("/hi/donors?q=Dahiya&sim=0");
  await page.getByTestId("lang-switch").first().click();
  await expect(page).toHaveURL(/\/en\/donors\?q=Dahiya/);
  await page.goto("/en/hall");
  await page.getByTestId("lang-switch").first().click();
  await expect(page).toHaveURL(/\/hi\/hall$/);
});

async function fillDonateForm(page: Page, name: string) {
  await page.getByRole("radio", { name: "₹2,100" }).click();
  await page.getByLabel(/^Full name/).fill(name);
  await page.getByLabel(/^Father's \/ husband's name/).fill("Sh. Test Singh");
  await page.getByLabel(/^Village \/ area/).fill("Kair");
  await page.getByLabel(/^Mobile number/).fill("9876543210");
  await page.getByRole("checkbox").check();
}

test("donate → test success → receipt, visible live in another tab", async ({ context }) => {
  test.skip(!WRITES, writeSkip);
  const watcher = await context.newPage();
  await watcher.goto("/en?sim=0");
  await expect(watcher.getByTestId("ticker")).toBeVisible();

  const page = await context.newPage();
  const errors = trackErrors(page);
  await page.goto("/en/donate?sim=0");
  const name = `Smoke Donor ${Date.now() % 100000}`;
  await fillDonateForm(page, name);
  await page.getByTestId("donate-submit").click();
  await expect(page.getByTestId("payment-dialog")).toBeVisible();
  await page.getByTestId("pay-success").click();

  await expect(page).toHaveURL(/\/en\/donate\/success\?id=/);
  const receiptNo = await page.getByTestId("receipt-no").innerText();
  expect(receiptNo).toMatch(/^JBN\/\d{4}-\d{2}\/\d{4}$/);

  // The other tab's ticker updates via BroadcastChannel within 2 s.
  await expect(watcher.getByTestId("ticker")).toContainText(name, { timeout: 2000 });

  await page.getByTestId("view-receipt").click();
  await expect(page.getByTestId("receipt-number")).toHaveText(receiptNo);
  await expect(page.getByTestId("receipt-amount")).toHaveText("₹2,100");
  // An English receipt is wholly English; the Hindi one wholly Hindi.
  await expect(page.getByTestId("words-en")).toHaveText("Rupees Two Thousand One Hundred Only");
  await expect(page.getByTestId("words-hi")).toHaveCount(0);
  await expect(page.getByTestId("receipt")).toContainText("SAMPLE: NOT VALID");
  await page.goto(page.url().replace("/en/receipt/", "/hi/receipt/"));
  await expect(page.getByTestId("words-hi")).toHaveText("दो हज़ार एक सौ रुपये मात्र");
  await expect(page.getByTestId("words-en")).toHaveCount(0);
  await expect(page.getByTestId("receipt")).toContainText("नमूना: मान्य नहीं");
  await expect(page.getByTestId("receipt")).toContainText(/स्मो/);
  await page.goBack();

  await page.goto(`/en/donors?q=${encodeURIComponent(name)}`);
  await expect(page.getByTestId("donor-wall")).toContainText(name);
  expect(errors).toEqual([]);
});

test("a failed payment never shows on the wall or ticker", async ({ page }) => {
  test.skip(!WRITES, writeSkip);
  await page.goto("/en/donate?sim=0");
  const name = `Failed Payer ${Date.now() % 100000}`;
  await fillDonateForm(page, name);
  await page.getByTestId("donate-submit").click();
  await page.getByTestId("pay-failure").click();
  await expect(page.getByTestId("pay-failed-msg")).toBeVisible();

  await page.goto(`/en/donors?q=${encodeURIComponent(name)}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("wall-total")).toContainText("Showing 0 donations");
  await page.goto("/en?sim=0");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("ticker")).not.toContainText(name);
});

async function adminLogin(page: Page) {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test("admin offline donation appears on the public wall", async ({ page }) => {
  test.skip(!WRITES || !ADMIN_PASSWORD, "needs E2E_ALLOW_WRITES=1 and E2E_ADMIN_PASSWORD (Supabase Auth admin)");
  await adminLogin(page);
  await page.goto("/admin/donations");
  await page.getByTestId("add-offline").click();
  const form = page.getByTestId("offline-form");
  const name = `Offline Donor ${Date.now() % 100000}`;
  await form.getByLabel(/^Reference no/).fill("Cash book p.99");
  await form.getByLabel(/^Amount/).fill("5100");
  await form.getByLabel(/^Donor name/).fill(name);
  await form.getByLabel(/^Father's/).fill("Sh. Ram Kishan");
  await form.getByLabel(/^Village/).fill("Dhansa");
  await form.getByLabel(/^Mobile/).fill("9812345678");
  await form.getByRole("button", { name: "Save donation" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toContainText(/Receipt JBN\//);

  await page.goto(`/en/donors?q=${encodeURIComponent(name)}`);
  await expect(page.getByTestId("donor-wall")).toContainText(name);
  await expect(page.getByTestId("donor-wall")).toContainText("₹5,100");
});

test("two halls: confirming both blocks the date on /hall; a clashing confirm in the same hall is rejected", async ({ page }) => {
  test.skip(!WRITES || !ADMIN_PASSWORD, "needs E2E_ALLOW_WRITES=1 and E2E_ADMIN_PASSWORD (Supabase Auth admin)");
  const FULL = "2027-08-18", PART = "2027-08-20";
  const clean = () => db().from("bookings").delete().like("name", "Halls %");
  await clean();
  const row = (name: string, date: string, slot: string, hall: string | null, extra = {}) => ({ name: `Halls ${name}`, date, slot, hall, status: "enquiry", mobile: "9811111111", event_type: "wedding", guests: 100, message: "", ...extra });
  const { error } = await db().from("bookings").insert([
    row("Ground", FULL, "full", "ground"), row("Basement", FULL, "full", "basement"),
    row("Guests", FULL, "full", null, { event_type: "rooms", rooms: 2, nights: 1 }),
    row("Evening", PART, "evening", "ground"), row("Clash", PART, "evening", "ground"),
  ]);
  expect(error).toBeNull();
  await adminLogin(page);
  await page.goto("/admin/bookings");
  const card = (name: string) => page.getByTestId("bookings-list").locator("> li", { hasText: `Halls ${name}` });
  // Both halls, and guest rooms on the same day, which are not a hall and never clash.
  for (const name of ["Ground", "Basement", "Guests", "Evening"]) {
    await card(name).locator('[data-action="confirmed"]').click();
    await expect(page.getByTestId("booking-msg")).toContainText(`Halls ${name}`);
    await expect(page.getByTestId("booking-msg")).toContainText("is now confirmed");
  }
  await card("Clash").locator('[data-action="confirmed"]').click();
  await expect(page.getByTestId("booking-msg")).toContainText("Cannot confirm");

  // The public page: typing a date brings its month and its slots.
  await page.goto("/en/hall");
  await page.getByLabel(/^Date/).fill(FULL);
  await expect(page.locator(`[data-day="${FULL}"]`)).toHaveAttribute("data-status", "booked");
  await expect(page.locator(`[data-day="${PART}"]`)).toHaveAttribute("data-status", "partial");
  await expect(page.locator('[data-slot][data-state="booked"]')).toHaveCount(6);
  await page.getByLabel(/^Date/).fill(PART);
  await expect(page.locator('[data-slot="ground-evening"]')).toHaveAttribute("data-state", "booked");
  await expect(page.locator('[data-slot="ground-full"]')).toHaveAttribute("data-state", "booked");
  await expect(page.locator('[data-slot="ground-morning"]')).toHaveAttribute("data-state", "free");
  await expect(page.locator('[data-slot="basement-evening"]')).toHaveAttribute("data-state", "free");
  await clean();
});

test("contact pages link to office contacts without exposing placeholder details", async ({ page }) => {
  for (const locale of ["hi", "en"] as const) {
    await page.goto(`/${locale}/contact`);
    await expect(page.locator('a[href^="tel:"][href*="XXXX"]')).toHaveCount(0);
    await expect(page.locator('a[href*="example.org"]')).toHaveCount(0);
    await expect(page.locator('main a[href^="tel:"]').first()).toBeVisible();
    await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible();
  }
});

test("members: a search with no match says so", async ({ page }) => {
  await page.goto("/en/members");
  await page.getByLabel("Search by name, village or gotra").fill("zzzz-no-such-member");
  await expect(page.getByTestId("members-empty")).toHaveAttribute("data-kind", "search");
  await expect(page.getByTestId("members-empty")).toHaveText("No members match your search");
});

// The home page no longer lists the donor tiers (38d6137), and no page shows tier amounts now; the "below ₹…" wording is covered by tierRange's unit test.
test("home: the hero shows the 13 December inauguration", async ({ page }) => {
  await page.goto("/en?sim=0");
  await expect(page.locator("#hero")).toContainText(/Inauguration: 13 December 2026|Inaugurated on 13 December 2026/);
});

test("admin pages, 2-step page included, need a sign-in", async ({ page }) => {
  for (const path of ["/admin", "/admin/mfa", "/admin/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
});

test("/donate is a static page that still takes the home page's ?amount=", async ({ page }) => {
  await page.goto("/en/donate?amount=5100&sim=0");
  await expect(page.getByRole("radio", { name: "₹5,100" })).toBeChecked();
  await page.goto("/en/donate?amount=777&sim=0");
  await expect(page.getByLabel(/other amount/i)).toHaveValue("777");
  await page.goto("/en/donate?amount=abc&sim=0");
  await expect(page.getByRole("radio", { name: "₹1,100" })).toBeChecked();
});

test("a receipt link with an unknown id is a real 404 with the site's not-found page", async ({ page }) => {
  for (const [locale, id] of [["hi", "00000000-0000-4000-8000-000000000000"], ["en", "don-0007"], ["en", "not-a-receipt"]] as const) {
    const res = await page.goto(`/${locale}/receipt/${id}`);
    expect(res?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("receipt")).toHaveCount(0);
  }
});

test("a certificate link with an unknown id is a real 404, page and PDF", async ({ page, request }) => {
  const id = "00000000-0000-4000-8000-000000000000";
  const res = await page.goto(`/hi/certificate/${id}`);
  expect(res?.status()).toBe(404);
  await expect(page.getByTestId("certificate")).toHaveCount(0);
  expect((await request.get(`/api/certificates/${id}/pdf`)).status()).toBe(404);
});
