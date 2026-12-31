import { expect, test } from "@playwright/test";
import { clearRateLimits, db, setTrust, utr, WRITES, writeSkip } from "./db";

const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const DATE = "2027-09-10";

/**
 * Room counts and the advance, end to end: the rooms are held → the office asks →
 * the customer pays by UPI and sends the UTR → the office checks it, which
 * confirms the booking → the room calendar fills. Writes to the database (throwaway only).
 */
test.describe("room booking and advance", () => {
  test.skip(!WRITES || !ADMIN_PASSWORD, `${writeSkip}; also needs E2E_ADMIN_PASSWORD`);

  const clean = async () => {
    const { data } = await db().from("bookings").select("id").like("name", "Advance %");
    const ids = (data ?? []).map((b) => b.id);
    await db().from("booking_payments").delete().in("booking_id", ids);
    await db().from("bookings").delete().in("id", ids);
    await clearRateLimits();
  };
  test.beforeAll(async () => {
    await clean();
    await setTrust({ upi_id: "test@upi", upi_manual: true });
  });
  test.afterAll(async () => {
    await clean();
    await setTrust({ upi_id: "", upi_manual: false });
  });

  test("a room hold is asked for an advance, pays, is checked and confirmed", async ({ page }) => {
    // 1. The customer asks for 20 rooms for 2 nights.
    await page.goto("/en/rooms");
    await page.getByLabel(/^Check-in date/).fill(DATE);
    await page.getByLabel(/^Nights/).fill("2");
    await page.getByLabel(/^Rooms/).fill("20");
    await page.getByLabel(/^Your name/).fill("Advance Tester");
    await page.getByLabel(/^Mobile number/).fill("9811111112");
    await page.getByRole("button", { name: "Hold these rooms for 24 hours" }).click();
    await expect(page.getByTestId("hold-done")).toBeVisible();
    // Its WhatsApp button carries the whole form.
    const wa = decodeURIComponent((await page.getByTestId("hold-done").getByRole("link", { name: /WhatsApp/ }).getAttribute("href"))!);
    expect(wa).toContain("Name: Advance Tester");

    // 2. The office asks for an advance.
    await page.goto("/admin/login");
    await page.getByLabel("Password").fill(ADMIN_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/bookings");
    const card = page.getByTestId("bookings-list").locator("> li", { hasText: "Advance Tester" });
    await expect(card).toContainText("20 rooms, 2 nights, check-out 12 September 2027");
    await card.locator('[data-action="ask-advance"]').click();
    const ask = page.getByTestId("ask-advance");
    await ask.getByLabel(/^Agreed rent/).fill("1000");
    await ask.getByLabel(/^Total advance/).fill("2000");
    await ask.getByRole("button", { name: "Make payment link" }).click();
    await expect(ask.getByRole("alert")).toContainText("cannot be more than the rent");
    await ask.getByLabel(/^Total advance/).fill("400");
    await ask.getByRole("button", { name: "Make payment link" }).click();
    await expect(card).toContainText("tentative");
    const link = await card.getByRole("link", { name: "See the page" }).getAttribute("href");
    expect(link).toMatch(/^\/hi\/booking\/[0-9a-f]{32}$/);
    expect(decodeURIComponent((await card.getByRole("link", { name: "Send link on WhatsApp" }).getAttribute("href"))!)).toContain(link!);

    // 3. The customer pays and sends a UTR.
    const paid = utr();
    await page.goto(link!.replace("/hi/", "/en/"));
    const state = page.getByTestId("booking-state");
    await expect(state).toHaveAttribute("data-state", "pay");
    await expect(state).toContainText("₹400");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByLabel(/^UTR/).fill("123");
    await page.getByRole("button", { name: "Send UTR to the office" }).click();
    await expect(page.getByText("Enter the 12-digit UTR number.")).toBeVisible();
    await page.getByLabel(/^UTR/).fill(paid);
    await page.getByRole("button", { name: "Send UTR to the office" }).click();
    await expect(state).toHaveAttribute("data-state", "pending");

    // …and the same UTR cannot also be used for a donation.
    const { error } = await db().from("donations").insert({
      fund_id: (await db().from("funds").select("id").limit(1).single()).data!.id, amount_paise: 100, donor_name: "Advance Copy", donor_mobile: "9811111113",
      source: "upi_manual", status: "pending", payment_ref: paid,
    });
    expect(error?.message).toContain("DUPLICATE_UTR");

    // 4. The office does not find it; the customer is told, and sends it again.
    page.on("dialog", (d) => d.accept());
    await page.goto("/admin/bookings?payments=pending");
    await card.getByRole("button", { name: "Not in bank…" }).click();
    await card.getByLabel(/^Reason/).fill("Not in the statement yet");
    await card.getByRole("button", { name: "Mark not found" }).click();
    await expect(page.getByTestId("booking-msg")).toContainText("marked as not found");
    await page.goto(link!.replace("/hi/", "/en/"));
    await expect(state).toContainText(`could not find a payment with UTR ${paid}`);
    await page.getByLabel(/^UTR/).fill(paid);
    await page.getByRole("button", { name: "Send UTR to the office" }).click();
    await expect(state).toHaveAttribute("data-state", "pending");

    // 5. The office finds it; the whole advance is in, so that confirms the booking.
    await page.goto("/admin/bookings");
    await card.locator('[data-action="verify-payment"]').click();
    await expect(card).toContainText("received in full");
    await expect(card).toContainText("balance ₹600");
    await expect(card.getByText("confirmed", { exact: true })).toBeVisible();
    await page.goto(link!.replace("/hi/", "/en/"));
    await expect(state).toHaveAttribute("data-state", "received");
    await expect(state).toContainText("Your booking is confirmed.");

    // 6. 4 of 24 rooms are left on both nights, and the form says so.
    await page.goto("/en/rooms");
    await page.getByLabel(/^Check-in date/).fill(DATE);
    const cell = page.locator(`[data-day="${DATE}"]`);
    // The heading changes at once; the days slide in after it.
    const month = page.getByRole("heading", { name: "September 2027" });
    const anyMonth = page.getByRole("heading", { name: /^[A-Z][a-z]+ 20\d\d$/ });
    for (let i = 0; i < 12 && !(await month.count()); i++) {
      const shown = await anyMonth.first().textContent();
      await page.getByRole("button", { name: "Next month" }).click();
      await expect(page.getByRole("heading", { name: shown!, exact: true })).toHaveCount(0);
      // For a moment no month is shown at all: wait for the new one, or September is skipped.
      await expect(anyMonth).toHaveCount(1);
    }
    await expect(cell).toHaveAttribute("aria-label", /4 rooms free/);
    await page.getByLabel(/^Rooms/).fill("5");
    await expect(page.getByTestId("rooms-free")).toContainText("Only 4 rooms are free");
    await expect(page.getByRole("button", { name: /^Hold these rooms/ })).toBeDisabled();
    await page.getByLabel(/^Rooms/).fill("4");
    await expect(page.getByTestId("rooms-free")).toContainText("4 rooms are free for these nights");
  });

  test("the database refuses to confirm more rooms than there are", async () => {
    const row = (name: string, rooms: number) => ({ name, rooms, nights: 1, date: "2027-10-05", slot: "full", mobile: "9811111114", event_type: "rooms", status: "confirmed" });
    expect((await db().from("bookings").insert(row("Advance A", 20))).error).toBeNull();
    expect((await db().from("bookings").insert(row("Advance B", 5))).error?.message).toContain("ROOMS_FULL");
    expect((await db().from("bookings").insert(row("Advance C", 4))).error).toBeNull();
  });

  test("an unknown booking link is a 404", async ({ page }) => {
    for (const token of ["nope", "0".repeat(32)]) expect((await page.goto(`/hi/booking/${token}`))?.status()).toBe(404);
  });
});
