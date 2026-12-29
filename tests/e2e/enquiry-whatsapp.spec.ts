import { expect, test, type Page } from "@playwright/test";

/**
 * Sending a hall or room enquiry opens WhatsApp to the Treasurer with the whole
 * form written in. The save (/api/rpc) and wa.me are both stubbed, so nothing
 * is stored or sent.
 */
async function stub(page: Page, save: { status: number; body: object } = { status: 200, body: { result: null } }) {
  const opened: URL[] = [];
  const saved: unknown[] = [];
  await page.route("**/api/rpc", async (route) => {
    const body = route.request().postDataJSON() as { method: string; args: unknown[] };
    if (body.method === "bookings.createEnquiry") {
      saved.push(body.args[0]);
      return route.fulfill({ status: save.status, json: save.body });
    }
    if (body.method === "bookings.publicRooms") return route.fulfill({ json: { result: { total: 24, nights: [] } } });
    return route.fulfill({ json: { result: [] } });
  });
  // 204: the browser stays on the page, as a phone does when the app opens.
  await page.context().route("https://wa.me/**", (route) => {
    opened.push(new URL(route.request().url()));
    return route.fulfill({ status: 204 });
  });
  return { opened, saved };
}

async function fillHall(page: Page) {
  const form = page.getByTestId("enquiry-form");
  await form.locator('[name="date"]').fill("2027-02-14");
  await form.locator('[name="slot"]').selectOption("evening");
  await form.locator('[name="hall"]').selectOption("basement");
  await form.locator('[name="name"]').fill("Ram Singh");
  await form.locator('[name="mobile"]').fill("+91 98111 11111");
  await form.locator('[name="guests"]').fill("250");
  await form.locator('[name="message"]').fill("DJ & catering #1");
  await form.locator('button[type="submit"]').click();
}

test("hall enquiry: saved, then WhatsApp opens to the Treasurer with every answer", async ({ page }) => {
  const { opened, saved } = await stub(page);
  await page.goto("/en/hall");
  await fillHall(page);
  await expect(page.getByTestId("enquiry-done")).toBeVisible();
  await expect.poll(() => opened.length).toBe(1);
  expect(saved).toHaveLength(1);
  expect(opened[0].pathname).toBe("/919990029999");
  expect(opened[0].searchParams.get("text")).toBe(
    [
      "*Jat Bhawan: hall booking enquiry*", "",
      "Name: Ram Singh", "Mobile number: 9811111111", "Type of event: Wedding", "Date: Sunday, 14 February 2027",
      "Slot: Evening", "Hall: Basement hall", "Expected guests: 250", "Message: DJ & catering #1",
    ].join("\n"),
  );
  await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toHaveAttribute("href", opened[0].href);
});

test("room enquiry in Hindi: check-in, check-out, nights and rooms are in the message", async ({ page }) => {
  const { opened } = await stub(page);
  await page.goto("/hi/rooms");
  const form = page.getByTestId("room-enquiry-form");
  await form.locator('[name="date"]').fill("2027-02-27");
  await form.locator('[name="nights"]').fill("3");
  await form.locator('[name="rooms"]').fill("4");
  await form.locator('[name="guests"]').fill("8");
  await form.locator('[name="name"]').fill("राम सिंह");
  await form.locator('[name="mobile"]').fill("9811111111");
  await form.locator('button[type="submit"]').click();
  await expect.poll(() => opened.length).toBe(1);
  const text = opened[0].searchParams.get("text")!;
  expect(text).toMatch(/^\*जाट भवन: कमरों की पूछताछ\*\n\nनाम: राम सिंह\n/);
  expect(text).toMatch(/चेक-इन की तिथि: .*27 फ़रवरी 2027/);
  expect(text).toMatch(/चेक-आउट की तिथि: .*2 मार्च 2027/);
  expect(text).toContain("कितनी रातें: 3\nकितने कमरे: 4\nमेहमान: 8");
  expect(text).not.toContain("संदेश");
});

test("WhatsApp does not open when the enquiry could not be saved", async ({ page }) => {
  const { opened } = await stub(page, { status: 500, body: { error: "Server error" } });
  await page.goto("/en/hall");
  await fillHall(page);
  await expect(page.getByTestId("enquiry-failed")).toBeVisible();
  expect(opened).toHaveLength(0);
});
