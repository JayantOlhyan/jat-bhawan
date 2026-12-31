import { expect, test, type Page } from "@playwright/test";
import { clearRateLimits, db, revalidateSite, setTrust, utr, WRITES, writeSkip } from "./db";

/** Flows that write: run only against a throwaway database (see db.ts). */
test.describe.configure({ mode: "serial" });
test.skip(!WRITES, writeSkip);
test.beforeAll(() => clearRateLimits());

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

  test("donate is blocked: maintenance notice instead of the form, API 503 no_upi", async ({ page }) => {
    for (const locale of ["hi", "en"]) {
      await page.goto(`/${locale}/donate?sim=0`);
      await expect(page.getByTestId("donate-closed")).toBeVisible();
      await expect(page.getByTestId("upi-manual")).toHaveCount(0);
      await expect(page.getByTestId("donate-form")).toHaveCount(0);
    }
    await expect(page.getByTestId("donate-closed")).toContainText("Online donation is under maintenance");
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
    await db().from("membership_plans").update({ active: true }).eq("id", "plan-general");
    await revalidateSite();
    const ref = utr();
    for (const [locale, expectOk] of [["en", true], ["hi", false]] as const) {
      await page.goto(`/${locale}/membership`);
      const form = page.getByTestId("membership-form");
      await form.locator("#m-name").fill(`Member Test ${ref.slice(-4)}`);
      await form.locator("#m-fatherName").fill("Sh. Ram Singh");
      await form.locator("#m-village").fill("Najafgarh");
      await form.locator("#m-address").fill("Jharoda Road, Najafgarh, New Delhi 110043");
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

    // The fee's UTR can't be claimed again as a donation, not even after the member is deleted.
    const donateAgain = () => page.request.post("/api/donate", {
      data: { fundId: "fund-general", amountRupees: 2100, donorName: "Dup Test", donorFatherName: "Sh. A", donorVillage: "Kair",
        donorMobile: "9811122244", display: "full", consent: true, utr: ref },
    });
    const res = await donateAgain();
    expect(res.status()).toBe(409);
    expect((await res.json()).code).toBe("duplicate_utr");
    const { error: deleteError } = await db().from("members").delete().eq("id", member.id);
    expect(deleteError).toBeNull();
    const { data: kept } = await db().from("membership_applications").select("status, member_id").eq("id", apps![0].id);
    expect(kept).toEqual([{ status: "approved", member_id: null }]);
    expect((await donateAgain()).status()).toBe(409);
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

test.describe("abuse protection", () => {
  const enquiry = (mobile: string) => ({
    date: "2027-03-15", slot: "evening", name: "Limit Tester", mobile, eventType: "wedding", guests: 100, message: "",
  });
  const human = () => ({ website: "", startedAt: Date.now() - 5000 });

  test("6 rapid enquiries from one IP: the 6th gets 429", async ({ request }) => {
    const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request.post("/api/rpc", {
        headers: { "x-forwarded-for": ip },
        data: { method: "bookings.createEnquiry", args: [enquiry(`98100000${String(i).padStart(2, "0")}`), human()] },
      });
      statuses.push(res.status());
      if (i === 5) expect(await res.json()).toMatchObject({ code: "rate_limited" });
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });

  test("a filled honeypot or a 1-second submit is answered OK but nothing is stored", async ({ request }) => {
    const name = `Honeypot ${Date.now() % 100000}`;
    for (const guard of [{ website: "http://spam.example", startedAt: Date.now() - 9000 }, { website: "", startedAt: Date.now() - 1000 }]) {
      const res = await request.post("/api/rpc", {
        headers: { "x-forwarded-for": "198.51.100.7" },
        data: { method: "bookings.createEnquiry", args: [{ ...enquiry("9810099999"), name }, guard] },
      });
      expect(res.status()).toBe(200);
    }
    const { count } = await db().from("bookings").select("*", { count: "exact", head: true }).eq("name", name);
    expect(count).toBe(0);
  });

  test("the hall form shows the 429 message in Hindi", async ({ page }) => {
    await clearRateLimits();
    // Use up this browser's allowance (it has no X-Forwarded-For, like every page in these tests).
    for (let i = 0; i < 5; i++) {
      await page.request.post("/api/rpc", { data: { method: "bookings.createEnquiry", args: [enquiry(`98200000${i}0`), human()] } });
    }
    await page.goto("/hi/hall");
    await page.locator('[data-testid="enquiry-form"] input[name="date"]').fill("2027-03-16");
    await page.locator('[data-slot="ground-evening"]').click();
    await page.locator('[data-testid="enquiry-form"] input[name="name"]').fill("Rate Tester");
    await page.locator('[data-testid="enquiry-form"] input[name="mobile"]').fill("9820000099");
    await page.locator('[data-testid="enquiry-form"] button[type="submit"]').click();
    await expect(page.getByTestId("enquiry-failed")).toHaveText(/बहुत अधिक प्रयास/);
    await clearRateLimits();
  });
});

test("admin sign-in: after 5 wrong passwords from one IP, sign-in is paused", async ({ page }) => {
  await clearRateLimits();
  for (let i = 0; i < 5; i++) {
    await page.goto("/admin/login");
    await page.getByLabel("Password").fill(`wrong-password-${i}`);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("main p[role=alert]")).toHaveText("Wrong password. Try again.");
  }
  await page.getByLabel("Password").fill("wrong-password-again");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("main p[role=alert]")).toHaveText(/Too many wrong passwords/);
  await clearRateLimits();
});

test("donor names on English pages: rules fix Hindi entries; the office's English spelling wins", async ({ page }) => {
  const { data: row, error } = await db().from("donations").insert({
    fund_id: "fund-general", amount_paise: 510000, donor_name: "टेकचन्द पुत्र चुन्नीलाल", donor_father_name: "मा. तारीफ सिंह",
    donor_village: "नया बाजार", donor_mobile: "9876543210", display: "full", source: "cash", status: "pending",
    payment_ref: `E2E-${utr()}`, is_sample: true,
  }).select("id").single();
  expect(error).toBeNull();
  const id = row!.id as string;
  try {
    expect((await db().rpc("verify_donation", { p_id: id, p_payment_ref: null })).error).toBeNull();
    await revalidateSite(); // written straight to the database: clear the cached donor list
    await page.goto(`/en/donors?q=${encodeURIComponent("Tekchand")}`);
    // Scoped to this row: the imported register holds a donor of the same name.
    const wall = page.locator(`[data-id="${id}"]`);
    await expect(wall.getByText("Tekchand s/o Chunnilal")).toBeVisible();
    await expect(wall.getByText("Master Tarif Singh")).toBeVisible();
    await expect(wall.getByText("Naya Bazar")).toBeVisible();

    await db().from("donations").update({ donor_name_en: "Tek Chand s/o Chunni Lal", donor_village_en: "Naya Bazaar, Najafgarh" }).eq("id", id);
    await revalidateSite();
    await page.goto(`/en/donors?q=${encodeURIComponent("Tek Chand")}`);
    await expect(wall.getByText("Tek Chand s/o Chunni Lal")).toBeVisible();
    await expect(wall.getByText("Naya Bazaar, Najafgarh")).toBeVisible();
    await page.goto(`/en/receipt/${id}`);
    await expect(page.getByText("Tek Chand s/o Chunni Lal").first()).toBeVisible();

    // Hindi pages always show the entry as written.
    await page.goto(`/hi/donors?q=${encodeURIComponent("टेकचन्द")}`);
    await expect(wall.getByText("टेकचन्द पुत्र चुन्नीलाल")).toBeVisible();
  } finally {
    await db().from("donations").delete().eq("id", id);
  }
});

test("old register: shown as 'Old register' on the wall, never in the ticker or a financial year", async ({ page }) => {
  const { data: rows, error } = await db().from("donations").select("id, donor_name, register_no").eq("is_legacy", true).order("register_no").limit(1);
  expect(error).toBeNull();
  test.skip(!rows?.length, "needs the imported register (scripts/import-legacy-donors.mts) in the test database");
  const legacy = rows![0];
  const name = legacy.donor_name as string;

  for (const [locale, label] of [["hi", "पुराना रजिस्टर"], ["en", "Old register"]] as const) {
    await page.goto(`/${locale}/donors?q=${encodeURIComponent(name)}`);
    const row = page.locator(`[data-id="${legacy.id}"]`);
    await expect(row.getByTestId("old-register")).toHaveText(label);
    await expect(row.locator("time")).toHaveCount(0);
  }

  // Its stand-in date (1 Apr 2025) is in FY 2025-26; filtering by that year leaves it out.
  await page.goto(`/en/donors?q=${encodeURIComponent(name)}&fy=2025-26`);
  await expect(page.locator(`[data-id="${legacy.id}"]`)).toHaveCount(0);

  // The ticker's data source skips register rows.
  const res = await page.request.post("/api/rpc", { data: { method: "donations.latestPublic", args: [100] } });
  const latest = (await res.json()).result as Array<{ id: string; legacy: boolean }>;
  expect(latest.some((d) => d.legacy)).toBe(false);
});

test.describe("/verify", () => {
  test.beforeEach(() => clearRateLimits());

  test("a receipt number: valid, then cancelled once voided; shows only what the donor wall shows", async ({ page }) => {
    const add = async (display: string) => {
      const { data, error } = await db().from("donations").insert({
        fund_id: "fund-general", amount_paise: 310000, donor_name: "Verify Test", donor_father_name: "Sh. A", donor_village: "Kair",
        donor_mobile: "9876543210", display, source: "cash", status: "pending", payment_ref: `E2E-${utr()}`, is_sample: true,
      }).select("id").single();
      expect(error).toBeNull();
      const { data: v, error: e } = await db().rpc("verify_donation", { p_id: data!.id, p_payment_ref: null }).single();
      expect(e).toBeNull();
      return { id: data!.id as string, receiptNo: (v as { receipt_no: string }).receipt_no };
    };
    const shown = await add("full");
    const anon = await add("anonymous");
    try {
      await page.goto(`/en/verify?code=${encodeURIComponent(shown.receiptNo)}`);
      const box = page.getByTestId("verify-receipt");
      await expect(box).toHaveAttribute("data-status", "verified");
      await expect(box).toContainText("Valid receipt");
      await expect(box).toContainText("Verify Test");
      await expect(box).toContainText("₹3,100");
      await expect(box).not.toContainText("9876543210");

      // The receipt number's slashes as a path, in Hindi.
      await page.goto(`/hi/verify/${shown.receiptNo.toLowerCase()}`);
      await expect(page.getByTestId("verify-receipt")).toContainText("मान्य रसीद");

      await page.goto(`/en/verify?code=${encodeURIComponent(anon.receiptNo)}`);
      await expect(page.getByTestId("verify-receipt")).toContainText("Anonymous");
      await expect(page.getByTestId("verify-receipt")).not.toContainText("Verify Test");
      await expect(page.getByTestId("verify-receipt")).not.toContainText("₹3,100");

      await db().from("donations").update({ status: "void", void_reason: "e2e" }).eq("id", shown.id);
      await page.goto(`/en/verify?code=${encodeURIComponent(shown.receiptNo)}`);
      await expect(page.getByTestId("verify-receipt")).toHaveAttribute("data-status", "void");
      await expect(page.getByTestId("verify-receipt")).toContainText("This receipt has been cancelled");
    } finally {
      await db().from("donations").delete().in("id", [shown.id, anon.id]);
    }
  });

  test("a member card code: valid, with a link to the card; unknown codes and junk say not found", async ({ page }) => {
    const { data: m, error } = await db().from("members").insert({
      name: "Card Check", father_name: "Sh. B", gotra: "Dahiya", village: "Kair", member_type: "life", member_no: `JBN-M-9${String(Date.now()).slice(-3)}`,
      consent_display: false, is_sample: true,
    }).select("id, card_code, member_no").single();
    expect(error).toBeNull();
    try {
      await page.goto(`/en/verify?code=${m!.card_code}`);
      const box = page.getByTestId("verify-card");
      await expect(box).toContainText("Valid member card");
      await expect(box).toContainText(m!.member_no);
      await box.getByRole("link", { name: "View card" }).click();
      await expect(page).toHaveURL(new RegExp(`/en/card/${m!.card_code}$`));

      for (const junk of ["JBN/2026-27/999999", "ffffffffffffffff", "hello there"]) {
        await page.goto(`/hi/verify?code=${encodeURIComponent(junk)}`);
        await expect(page.getByTestId("verify-none")).toContainText("कोई रिकॉर्ड नहीं मिला");
      }
    } finally {
      await db().from("members").delete().eq("id", m!.id);
    }
  });

  test("lookups are rate-limited per IP (30 per 10 minutes)", async ({ request }) => {
    const statuses: boolean[] = [];
    for (let i = 0; i < 31; i++) {
      const html = await (await request.get(`/en/verify?code=JBN/2026-27/9${String(i).padStart(4, "0")}`)).text();
      statuses.push(html.includes('data-testid="verify-limited"'));
    }
    expect(statuses.slice(0, 30).every((x) => !x)).toBe(true);
    expect(statuses[30]).toBe(true);
  });
});

test("invitation: a published one opens in both languages; drafts and unknown slugs are 404; admin methods need a sign-in", async ({ page }) => {
  const slug = `e2e-invite-${Date.now().toString(36)}`;
  const { data, error } = await db()
    .from("invitations")
    .insert({
      slug, title_hi: "परीक्षण निमंत्रण", title_en: "Test invitation", body_hi: "परीक्षण संदेश", body_en: "Test message",
      event_at: "2026-12-13T05:00:00Z", venue_hi: "परीक्षण स्थान", venue_en: "Test venue", map_url: "https://maps.example/x", is_published: false,
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  try {
    // A draft is not public.
    expect((await page.goto(`/hi/invite/${slug}`))?.status()).toBe(404);

    await db().from("invitations").update({ is_published: true }).eq("id", data!.id);
    for (const [locale, title, when, venue, share] of [
      ["hi", "परीक्षण निमंत्रण", "13 दिसंबर 2026", "परीक्षण स्थान", "व्हाट्सऐप पर भेजें"],
      ["en", "Test invitation", "13 December 2026", "Test venue", "Share on WhatsApp"],
    ] as const) {
      expect((await page.goto(`/${locale}/invite/${slug}`))?.status()).toBe(200);
      const inv = page.getByTestId("invitation");
      await expect(inv.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(inv.locator("time")).toContainText(when);
      await expect(inv.locator("time")).toContainText(/10:30/);
      await expect(inv.getByText(venue)).toBeVisible();
      await expect(inv.getByRole("link", { name: share })).toHaveAttribute("href", new RegExp(`wa\\.me.*${slug}`));
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    }

    expect((await page.goto("/en/invite/no-such-invitation"))?.status()).toBe(404);
    expect((await page.goto("/en/invite/..%2Fadmin"))?.status()).toBe(404);

    for (const method of ["invitations.list", "invitations.save", "invitations.remove"]) {
      const res = await page.request.post("/api/rpc", { data: { method, args: [] } });
      expect(res.status(), method).toBe(401);
    }
  } finally {
    await db().from("invitations").delete().eq("id", data!.id);
  }
});
