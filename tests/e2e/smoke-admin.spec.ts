import { expect, test, type Page } from "@playwright/test";
import { clearRateLimits, db, revalidateSite, WRITES, writeSkip } from "./db";

/** What the office adds and changes in the admin, and what a visitor then sees (migration 0023). */
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "";
test.describe.configure({ mode: "serial" });
test.skip(!WRITES || !ADMIN_PASSWORD, `${writeSkip}; also needs E2E_ADMIN_PASSWORD`);

const clean = async () => {
  await db().from("news").delete().like("title_en", "E2E %");
  await db().from("members").delete().like("name", "E2E %");
  await db().from("committee").delete().like("name", "E2E %");
  await clearRateLimits();
  await revalidateSite();
};
test.beforeAll(clean);
test.afterAll(clean);

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** A 3000 px wide photo drawn in the page, as a phone would give. */
async function bigPhoto(page: Page) {
  const b64 = await page.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 3000, height: 1500 });
    const x = c.getContext("2d")!;
    x.fillStyle = "#8a3324";
    x.fillRect(0, 0, 3000, 1500);
    return c.toDataURL("image/jpeg").split(",")[1];
  });
  return { name: "phone.jpg", mimeType: "image/jpeg", buffer: Buffer.from(b64, "base64") };
}

test("someone already signed in goes straight past the sign-in page", async ({ page }) => {
  await login(page);
  await page.goto("/admin/login");
  await expect(page).toHaveURL(/\/admin$/);
});

test("news: a draft is private; published, it is on /news, the home page and its own page; deleted, it is gone", async ({ page, request }) => {
  await login(page);
  await page.getByRole("link", { name: "Add news", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Title (English)").fill("E2E Annual meeting");
  await form.getByLabel("Text (English)").fill("First paragraph.\n\nSee https://example.com/agenda.");
  await form.getByLabel("Written by (optional)").fill("Hidden Writer");
  await form.getByLabel("Show this name").uncheck();
  await form.getByLabel("Main photo (optional)").setInputFiles(await bigPhoto(page));
  await expect(form.getByRole("button", { name: "Remove photo" })).toBeVisible();
  await form.getByRole("button", { name: "Save as draft" }).click();
  await expect(form).toBeHidden();

  const { data } = await db().from("news").select("slug, cover_src").eq("title_en", "E2E Annual meeting").single();
  expect((await request.get(`/en/news/${data!.slug}`)).status()).toBe(404);

  await page.getByLabel("E2E Annual meeting: published").click();
  await expect(page.locator(`[data-slug="${data!.slug}"]`)).toContainText("Published");
  for (const path of ["/en/news", "/en"]) {
    await expect(async () => {
      await page.goto(path);
      await expect(page.getByTestId("news-list")).toContainText("E2E Annual meeting", { timeout: 1000 });
    }).toPass();
  }
  // Written in English only: the Hindi page shows the English text, marked as English.
  await page.goto(`/hi/news/${data!.slug}`);
  const post = page.getByTestId("news-post");
  await expect(post.getByRole("heading", { level: 1 })).toHaveAttribute("lang", "en");
  await expect(post.getByRole("link", { name: "https://example.com/agenda" })).toHaveAttribute("href", "https://example.com/agenda");
  // A name that is switched off is not in the page at all, not even in its data.
  expect(await page.content()).not.toContain("Hidden Writer");
  // The 3000 px photo was shrunk before it was sent.
  await expect.poll(() => post.locator("img").first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(2000);

  await page.goto("/admin/news");
  await page.getByRole("button", { name: "Edit E2E Annual meeting" }).click();
  await page.getByRole("button", { name: "Delete…" }).click();
  await page.getByRole("button", { name: "Yes, delete permanently" }).click();
  await expect(page.locator(`[data-slug="${data!.slug}"]`)).toHaveCount(0);
  await expect.poll(async () => (await request.get(`/en/news/${data!.slug}`)).status()).toBe(404);
});

test("committee: a new person appears; with the name off only the post is shown, and the name is nowhere in the page", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: "Add committee member" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel(/^Name \(English\)/).fill("E2E Person");
  await form.getByLabel(/^Post \(English\)/).fill("Test Secretary");
  await form.getByLabel(/^Post \(Hindi\)/).fill("परीक्षण सचिव");
  await form.getByLabel(/^Phone/).fill("98111 22334");
  await form.getByLabel("Contact person (contact page and footer)").check();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByRole("alert")).toBeVisible(); // a contact person's number must be public
  await form.getByLabel("Show the phone number").check();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form).toBeHidden();

  await page.goto("/en/committee");
  await expect(page.getByTestId("committee")).toContainText("E2E Person");
  await page.goto("/en/contact");
  await expect(page.locator('main a[href="tel:+919811122334"]')).toBeVisible();

  await page.goto("/admin/committee");
  const toggle = page.getByLabel("E2E Person: show name");
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  for (const path of ["/en/committee", "/en/contact"]) {
    await page.goto(path);
    await expect(page.locator("main")).toContainText("Test Secretary");
    expect(await page.content()).not.toContain("E2E Person");
  }

  await page.goto("/admin/committee");
  await page.getByLabel("E2E Person: on the website").click();
  await expect(page.getByLabel("E2E Person: on the website")).not.toBeChecked();
  await page.goto("/en/committee");
  await expect(page.locator("main")).not.toContainText("Test Secretary");
});

test("members: name alone is enough to add one; the name can be hidden and searching for it finds nothing", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: "Add member", exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel(/^Name \(English\)/).fill("E2E Zorawar");
  await form.getByRole("button", { name: "Save member" }).click();
  await expect(form).toBeHidden();

  const search = async () => {
    await page.goto("/en/members");
    await page.getByLabel("Search by name, village or gotra").fill("E2E Zorawar");
  };
  await search();
  await expect(page.locator("main")).toContainText("E2E Zorawar");

  await page.goto("/admin/members");
  await page.getByLabel("Search").fill("E2E Zorawar");
  const toggle = page.getByLabel("E2E Zorawar: show name");
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await search();
  await expect(page.getByTestId("members-empty")).toBeVisible();
});

test("a line inside a list on the site can be changed and put back", async ({ page }) => {
  const key = "Home.facts.0.label";
  await db().from("site_content").delete().eq("key", key);
  await login(page);
  await page.goto("/admin/content");
  await page.getByLabel("Search all text").fill(key);
  const row = page.getByRole("listitem").filter({ hasText: key });
  await row.getByLabel(/^English/).fill("E2E halls label");
  await row.getByRole("button", { name: "Save" }).last().click();
  await expect(row.getByRole("status")).toHaveText("Saved");
  const seen = (shown: boolean) => expect(async () => {
    await page.goto("/en");
    const html = await page.locator("main").innerText();
    expect(html.includes("E2E halls label")).toBe(shown);
  }).toPass();
  await seen(true);
  await page.goto("/admin/content");
  await page.getByLabel("Search all text").fill(key);
  await page.getByRole("button", { name: "Restore built-in" }).click();
  await expect(page.getByRole("button", { name: "Restore built-in" })).toHaveCount(0);
  await seen(false);
});
