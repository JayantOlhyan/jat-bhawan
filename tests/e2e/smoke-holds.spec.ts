import { expect, test, type Page } from "@playwright/test";
import { clearRateLimits, db, setTrust, WRITES, writeSkip } from "./db";

/** Slot holds (migration 0022) and the online donation limit, as a visitor sees them. */
test.describe.configure({ mode: "serial" });
const DATE = "2027-07-14";

async function choose(page: Page, slot: string, name: string, mobile: string) {
  // A plain enquiry opens WhatsApp in the same tab: stay on the page, and never reach the real one.
  await page.context().route("https://wa.me/**", (route) => route.fulfill({ status: 204 }));
  await page.goto("/en/hall");
  await page.getByLabel(/^Date/).fill(DATE);
  await page.locator(`[data-slot="${slot}"]`).click();
  await page.getByLabel(/^Your name/).fill(name);
  await page.getByLabel(/^Mobile number/).fill(mobile);
}

test.describe("slot holds", () => {
  test.skip(!WRITES, writeSkip);
  const clean = async () => {
    await db().from("bookings").delete().like("name", "Hold %");
    await clearRateLimits();
  };
  test.beforeAll(clean);
  test.afterAll(clean);

  test("a slot is held, others wait for it, and it is free again when given back", async ({ page, browser }) => {
    await choose(page, "ground-evening", "Hold First", "9811100001");
    // Two more visitors have the same slot open before the first one holds it.
    const other = await (await browser.newContext()).newPage();
    await choose(other, "ground-evening", "Hold Second", "9811100002");
    // This one's live connection is down, so its board still says the slot is free.
    const stale = await (await browser.newContext()).newPage();
    await stale.routeWebSocket(/\/realtime\//, () => {});
    await choose(stale, "ground-evening", "Hold Late", "9811100004");

    await page.getByRole("button", { name: "Hold this slot for 24 hours" }).click();
    await expect(page.getByTestId("hold-done")).toContainText("14 July 2027, Ground floor hall, Evening is held for you until");

    // Too late: the database refuses, the visitor is told, and the board catches up.
    await stale.getByRole("button", { name: "Hold this slot for 24 hours" }).click();
    await expect(stale.getByTestId("enquiry-failed")).toContainText("Someone took this a moment ago");
    await expect(stale.locator('[data-slot="ground-evening"]')).toHaveAttribute("data-state", "held");
    await stale.context().close();

    // The other board changed by itself, without a press or a reload.
    await expect(other.locator('[data-slot="ground-evening"]')).toHaveAttribute("data-state", "held");
    await expect(other.locator('[data-slot="ground-full"]')).toHaveAttribute("data-state", "held");
    await expect(other.locator('[data-slot="ground-morning"]')).toHaveAttribute("data-state", "free");
    await expect(other.locator('[data-slot="basement-evening"]')).toHaveAttribute("data-state", "free");
    // They can wait for it instead.
    await other.getByRole("button", { name: "Ask for it if it becomes free" }).click();
    await expect(other.getByTestId("enquiry-done")).toBeVisible();
    const { data } = await db().from("bookings").select("name, status").like("name", "Hold %").order("name");
    expect(data).toEqual([{ name: "Hold First", status: "tentative" }, { name: "Hold Second", status: "enquiry" }]);

    // The private page counts down, and gives the slot back after a second press.
    await page.getByRole("link", { name: "Open my booking page" }).click();
    const state = page.getByTestId("booking-state");
    await expect(state).toHaveAttribute("data-state", "held");
    await expect(page.getByTestId("hold-countdown")).toContainText("23 h 59 min left");
    await page.getByRole("button", { name: "I no longer need this" }).click();
    await page.getByRole("button", { name: "Yes, give it up" }).click();
    await expect(state).toHaveAttribute("data-state", "closed");
    await other.goto("/en/hall");
    await other.getByLabel(/^Date/).fill(DATE);
    await expect(other.locator('[data-slot="ground-evening"]')).toHaveAttribute("data-state", "free");
  });

  test("a hold that runs out frees the slot by itself", async ({ page }) => {
    await choose(page, "basement-full", "Hold Third", "9811100003");
    await page.getByRole("button", { name: "Hold this slot for 24 hours" }).click();
    await page.getByRole("link", { name: "Open my booking page" }).click();
    await expect(page.getByTestId("booking-state")).toHaveAttribute("data-state", "held");
    await db().from("bookings").update({ hold_expires_at: new Date(Date.now() - 1000).toISOString() }).eq("name", "Hold Third");
    await page.reload();
    await expect(page.getByTestId("booking-state")).toHaveAttribute("data-state", "expired");
    await expect(page.getByTestId("booking-state")).toContainText("this is still free");
    await page.goto("/en/hall");
    await page.getByLabel(/^Date/).fill(DATE);
    await expect(page.locator('[data-slot="basement-full"]')).toHaveAttribute("data-state", "free");
  });

  test("with online holds turned off, the form sends a plain enquiry", async ({ page }) => {
    await db().from("booking_settings").update({ request_hold_hours: 0 }).eq("id", 1);
    try {
      await page.goto("/en/hall");
      await page.getByLabel(/^Date/).fill(DATE);
      await expect(page.getByTestId("enquiry-hall")).toBeVisible();
      await expect(page.getByTestId("slot-board")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Send enquiry" })).toBeEnabled();
    } finally {
      await db().from("booking_settings").update({ request_hold_hours: 24 }).eq("id", 1);
    }
  });
});

test("above one lakh, the donor is sent to the Treasurer with the message written", async ({ page }) => {
  if (WRITES) await setTrust({ upi_manual: true, upi_id: "test@upi" });
  await page.goto("/en/donate");
  await page.getByTestId("custom-amount").fill("100000");
  await expect(page.getByTestId("treasurer-card")).toHaveCount(0);
  await page.getByTestId("custom-amount").fill("250000");
  await expect(page.getByTestId("treasurer-card")).toContainText("Pankaj Shokeen");
  await expect(page.getByTestId("donate-submit")).toBeDisabled();
  const href = await page.getByTestId("treasurer-whatsapp").getAttribute("href");
  expect(href).toMatch(/^https:\/\/wa\.me\/919990029999\?text=/);
  expect(decodeURIComponent(href!)).toContain("I want to donate ₹2,50,000 to Jat Bhawan");
  if (WRITES) await setTrust({ upi_manual: false, upi_id: "" });
});
