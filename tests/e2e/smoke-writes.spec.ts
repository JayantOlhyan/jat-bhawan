import { expect, test, type Page } from "@playwright/test";
import { db, setTrust, utr, WRITES, writeSkip } from "./db";

/** Flows that write: run only against a throwaway database (see db.ts). */
test.describe.configure({ mode: "serial" });
test.skip(!WRITES, writeSkip);

async function fillDonate(page: Page, name: string, ref: string) {
  await page.getByRole("radio", { name: "₹2,100" }).click();
  await page.getByLabel(/^Full name/).fill(name);
  await page.getByLabel(/^Father's \/ husband's name/).fill("Sh. Test Singh");
  await page.getByLabel(/^Village \/ area/).fill("Kair");
  await page.getByLabel(/^Mobile number/).fill("9876543210");
  await page.getByLabel(/^UTR/).fill(ref);
  await page.getByRole("checkbox").check();
}

test.describe("manual UPI without a UPI ID", () => {
  test.beforeAll(() => setTrust({ upi_manual: true, upi_id: "" }));

  test("donate is blocked: no UTR field, submit disabled, API 503 no_upi", async ({ page }) => {
    for (const locale of ["hi", "en"]) {
      await page.goto(`/${locale}/donate?sim=0`);
      await expect(page.getByTestId("donate-closed")).toBeVisible();
      await expect(page.getByTestId("upi-manual")).toHaveCount(0);
      await expect(page.getByTestId("donate-submit")).toBeDisabled();
    }
    await expect(page.getByTestId("donate-closed")).toContainText("Online donation opens shortly");
    const res = await page.request.post("/api/donate", {
      data: { fundId: "fund-general", amountRupees: 2100, donorName: "Blocked Test", donorFatherName: "Sh. A", donorVillage: "Kair",
        donorMobile: "9876543210", display: "full", consent: true, utr: utr() },
    });
    expect(res.status()).toBe(503);
    expect((await res.json()).code).toBe("no_upi");
  });
});

test.describe("manual UPI with a UPI ID", () => {
  test.beforeAll(() => setTrust({ upi_manual: true, upi_id: "jatbhawan.test@upi" }));

  test("donate → pending; the same UTR again → 409 with a clear message", async ({ page }) => {
    const ref = utr();
    await page.goto("/en/donate?sim=0");
    await expect(page.getByRole("img", { name: "UPI payment QR code" })).toBeVisible();
    await fillDonate(page, `UPI Donor ${ref.slice(-5)}`, ref);
    await page.getByTestId("donate-submit").click();
    await expect(page).toHaveURL(/\/en\/donate\/success\?id=/);
    const { data } = await db().from("donations").select("status, payment_ref").eq("payment_ref", ref);
    expect(data).toEqual([{ status: "pending", payment_ref: ref }]);

    const res = await page.request.post("/api/donate", {
      data: { fundId: "fund-general", amountRupees: 2100, donorName: "Dup Test", donorFatherName: "Sh. A", donorVillage: "Kair",
        donorMobile: "9876543210", display: "full", consent: true, utr: ref },
    });
    expect(res.status()).toBe(409);
    expect((await res.json()).code).toBe("duplicate_utr");
  });

  test("membership: apply with photo + UTR; a reused UTR is refused in Hindi; approval issues a number and card", async ({ page }) => {
    // /membership is pre-rendered: the database must have plan-general active before `next build`.
    const ref = utr();
    for (const [locale, expectOk] of [["en", true], ["hi", false]] as const) {
      await page.goto(`/${locale}/membership`);
      const form = page.getByTestId("membership-form");
      await form.locator("#m-name").fill(`Member Test ${ref.slice(-4)}`);
      await form.locator("#m-fatherName").fill("Sh. Ram Singh");
      await form.locator("#m-village").fill("Najafgarh");
      await form.locator("#m-mobile").fill("9811122233");
      await form.locator("#m-photo").setInputFiles("tests/e2e/fixtures/photo.jpg");
      await form.locator("#m-utr").fill(ref);
      await form.getByRole("checkbox").nth(1).check();
      await form.getByRole("button").last().click();
      if (expectOk) await expect(page.getByTestId("membership-done")).toBeVisible();
      else await expect(form.locator("#m-utr-err")).toHaveText(/यह यूटीआर नंबर पहले ही/);
    }
    const { data: apps } = await db().from("membership_applications").select("id, photo_path, status").eq("payment_ref", ref);
    expect(apps).toHaveLength(1);
    expect(apps![0].photo_path).toMatch(/\.jpg$/);

    // Admin approval (same database function the admin "Approve" button calls).
    const { data: member, error } = await db().rpc("approve_application", { p_id: apps![0].id, p_actor: "e2e" });
    expect(error).toBeNull();
    expect(member.member_no).toMatch(/^JBN-M-\d{4}$/);
    const card = await page.goto(`/en/card/${member.card_code}`);
    expect(card?.status()).toBe(200);
    await expect(page.getByText(member.member_no).first()).toBeVisible();
  });
});

test("members: with nobody listed, the page says 'no members yet' and shows no search", async ({ page }) => {
  const { data: saved } = await db().from("members").select("*");
  await db().from("membership_applications").update({ member_id: null, status: "rejected", reject_reason: "e2e" }).not("member_id", "is", null);
  const { error } = await db().from("members").delete().not("id", "is", null);
  expect(error).toBeNull();
  try {
    for (const [locale, text] of [["hi", "अभी सूची में कोई सदस्य नहीं है"], ["en", "No members are listed yet"]] as const) {
      await page.goto(`/${locale}/members`);
      await expect(page.getByTestId("members-empty")).toHaveAttribute("data-kind", "none");
      await expect(page.getByTestId("members-empty")).toHaveText(text);
      await expect(page.getByRole("search")).toHaveCount(0);
    }
  } finally {
    if (saved?.length) await db().from("members").insert(saved);
  }
});
