import { z } from "zod";

/**
 * Shared Zod schemas. Error messages are translation keys in the
 * "Validation" namespace, so the UI shows them in the active language.
 */

export const MOBILE_RE = /^[6-9]\d{9}$/;
export const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
/** A UPI ID (VPA): name@bank, e.g. jatbhawan@sbi. */
export const UPI_ID_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

/**
 * Manual UPI is on but there is no UPI ID to pay to: donations cannot be taken
 * online (the form shows "call the office", the API answers 503 no_upi).
 */
export function upiMissing(trust: { upiManual?: boolean; upiId?: string }): boolean {
  return !!trust.upiManual && !(trust.upiId ?? "").trim();
}

/** 16 random bytes in hex: the private link of a booking (/booking/<token>). */
export const PAY_TOKEN_RE = /^[0-9a-f]{32}$/;
export const UTR_RE = /^\d{12}$/;
export const bookingPaymentSchema = z.object({ token: z.string().regex(PAY_TOKEN_RE), utr: z.string().trim().regex(UTR_RE, "utr") });

/** Accepts "98765 43210", "+91 9876543210", "09876543210" → "9876543210". */
export function normaliseMobile(v: string): string {
  const d = v.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return d.slice(2);
  if (d.length === 11 && d.startsWith("0")) return d.slice(1);
  return d;
}

const text = (key: string) => z.string().trim().min(2, key).max(80, key);
const name = text("name");
/** Its own message, so an empty father's name or village doesn't read "Please enter a name". */
const fatherName = text("fatherName");
const village = text("village");
const mobile = z
  .string()
  .transform(normaliseMobile)
  .refine((v) => MOBILE_RE.test(v), "mobile");
const optionalText = (max: number) => z.string().trim().max(max, "name").optional().or(z.literal(""));

export const donationDisplaySchema = z.enum(["full", "hide_amount", "anonymous"]);

/** The most that can be given online. Above it the donor is sent to the Treasurer on WhatsApp. */
export const MAX_ONLINE_DONATION_RUPEES = 1_00_000;
/** The most the office can enter for one donation (cash, cheque, bank transfer): a guard against typing mistakes. */
export const MAX_OFFICE_DONATION_RUPEES = 1_00_00_000;

export function donationFormSchema(opts: { has80g: boolean; upiManual: boolean }) {
  return z
    .object({
      fundId: z.string().min(1, "fund"),
      amountRupees: z
        .number({ error: "amountMin" })
        .int("amountWhole")
        .min(1, "amountMin")
        .max(MAX_ONLINE_DONATION_RUPEES, "amountMax"),
      donorName: name,
      donorFatherName: fatherName,
      donorVillage: village,
      donorGotra: optionalText(40),
      donorMobile: mobile,
      donorEmail: z.union([z.literal(""), z.email("email")]).optional(),
      donorPan: z.string().trim().toUpperCase().optional().or(z.literal("")),
      display: donationDisplaySchema,
      consent: z.literal(true, { error: "consent" }),
      utr: z.string().trim().optional().or(z.literal("")),
    })
    .superRefine((v, ctx) => {
      if (opts.has80g && v.donorPan && !PAN_RE.test(v.donorPan)) {
        ctx.addIssue({ code: "custom", path: ["donorPan"], message: "pan" });
      }
      if (opts.upiManual && !/^\d{12}$/.test(v.utr ?? "")) {
        ctx.addIssue({ code: "custom", path: ["utr"], message: "utr" });
      }
    });
}

export type DonationFormInput = z.input<ReturnType<typeof donationFormSchema>>;
export type DonationFormValues = z.output<ReturnType<typeof donationFormSchema>>;

export const bookingSlotSchema = z.enum(["full", "morning", "evening"]);
export const hallSchema = z.enum(["ground", "basement"]);
export const bookingDateSchema = z.iso.date("date").refine((date) => !date.startsWith("0000-"), "date");

export function enquirySchema(todayKey: string) {
  return z.object({
    name,
    mobile,
    eventType: z.string().min(1, "required"),
    date: bookingDateSchema.refine((d) => d >= todayKey, "datePast"),
    slot: bookingSlotSchema,
    // "" is "either hall" in the form's select.
    hall: z.enum(["", "ground", "basement"]).transform((h) => (h === "" ? null : h)),
    guests: z.number({ error: "guests" }).int("guests").min(1, "guests").max(2000, "guests"),
    message: z.string().trim().max(500, "message"),
  });
}

export type EnquiryInput = z.input<ReturnType<typeof enquirySchema>>;
export type EnquiryValues = z.output<ReturnType<typeof enquirySchema>>;

/**
 * Guest-room enquiry (/rooms). It is sent as a hall enquiry with the "rooms"
 * event type: the check-in date is the booking date, with the rooms and nights beside it.
 */
export function roomEnquirySchema(todayKey: string) {
  return z.object({
    name,
    mobile,
    date: bookingDateSchema.refine((d) => d >= todayKey, "datePast"),
    nights: z.number({ error: "nights" }).int("nights").min(1, "nights").max(30, "nights"),
    rooms: z.number({ error: "rooms" }).int("rooms").min(1, "rooms").max(24, "rooms"),
    guests: z.number({ error: "guests" }).int("guests").min(1, "guests").max(2000, "guests"),
    message: z.string().trim().max(500, "message"),
  });
}

export type RoomEnquiryInput = z.input<ReturnType<typeof roomEnquirySchema>>;
export type RoomEnquiryValues = z.output<ReturnType<typeof roomEnquirySchema>>;

// ---------- Admin (English-only) ----------

export const offlineDonationSchema = z.object({
  fundId: z.string().min(1, "Choose a fund"),
  amountRupees: z.number({ error: "Enter an amount" }).int("Whole rupees only").min(1, "Minimum ₹1").max(MAX_OFFICE_DONATION_RUPEES, "Maximum ₹1,00,00,000"),
  source: z.enum(["cash", "cheque", "upi_manual"]),
  paymentRef: z.string().trim().min(1, "Reference number is required").max(60),
  donorName: z.string().trim().min(2, "Enter the donor's name").max(80),
  donorFatherName: z.string().trim().min(2, "Enter the father's / husband's name").max(80),
  donorVillage: z.string().trim().min(2, "Enter the village").max(80),
  donorGotra: z.string().trim().max(40).optional().or(z.literal("")),
  donorMobile: z.string().transform(normaliseMobile).refine((v) => MOBILE_RE.test(v), "Enter a valid 10-digit mobile"),
  display: donationDisplaySchema,
  donatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
});

export type OfflineDonationInput = z.input<typeof offlineDonationSchema>;
export type OfflineDonationValues = z.output<typeof offlineDonationSchema>;

export const memberSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(80),
  nameHi: z.string().trim().max(80).optional().or(z.literal("")),
  // Only the name is needed: the old register and some applications have the rest blank.
  fatherName: z.string().trim().max(80),
  gotra: z.string().trim().max(40),
  village: z.string().trim().max(80),
  memberType: z.enum(["life", "general", "founder", "honorary"]),
  phone: z.string().trim().max(15).optional().or(z.literal("")),
  phonePublic: z.boolean(),
  consentDisplay: z.boolean(),
  showName: z.boolean(),
  showPhoto: z.boolean(),
  email: z.union([z.literal(""), z.email("Enter a valid email")]),
  validTill: z.union([z.literal(""), z.iso.date("Choose a date")]),
});

export type MemberFormValues = z.output<typeof memberSchema>;

export const committeeSchema = z.object({
  postHi: z.string().trim().min(2, "Enter the post in Hindi").max(60),
  postEn: z.string().trim().min(2, "Enter the post in English").max(60),
  postRank: z.number({ error: "Enter a rank" }).int().min(1).max(99),
  name: z.string().trim().min(2, "Enter a name").max(80),
  nameHi: z.string().trim().max(80).optional().or(z.literal("")),
  fatherName: z.string().trim().max(80),
  termLabel: z.string().trim().max(30),
  // 10 digits, so every number shown can be tapped to call.
  phone: z.string().trim().transform((v) => (v ? normaliseMobile(v) : "")).refine((v) => v === "" || /^\d{10}$/.test(v), "Enter a 10-digit number"),
  phonePublic: z.boolean(),
  visible: z.boolean(),
  showName: z.boolean(),
  showPhoto: z.boolean(),
  onHome: z.boolean(),
  isContact: z.boolean(),
}).refine((v) => !v.isContact || (v.phone && v.phonePublic), { path: ["isContact"], message: "A contact person needs a phone number that is shown on the site" });

export type CommitteeFormInput = z.input<typeof committeeSchema>;
export type CommitteeFormValues = z.output<typeof committeeSchema>;

export const voidSchema = z.object({ reason: z.string().trim().min(5, "Give a reason (at least 5 characters)") });

/** Public membership application. `utr` is required (12 digits) when the plan has a fee and UPI QR mode is on. */
export function membershipFormSchema(opts: { needsUtr: boolean }) {
  return z
    .object({
      planId: z.string().min(1, "plan"),
      name,
      nameHi: optionalText(80),
      fatherName,
      gotra: optionalText(40),
      village,
      address: z.string().trim().min(5, "address").max(300, "address"),
      dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dob").optional().or(z.literal("")),
      mobile,
      email: z.union([z.literal(""), z.email("email")]).optional(),
      proposerName: optionalText(80),
      consentDisplay: z.boolean(),
      consent: z.literal(true, { error: "consent" }),
      utr: z.string().trim().optional().or(z.literal("")),
    })
    .superRefine((v, ctx) => {
      if (opts.needsUtr && !/^\d{12}$/.test(v.utr ?? "")) ctx.addIssue({ code: "custom", path: ["utr"], message: "utr" });
    });
}
export type MembershipFormInput = z.input<ReturnType<typeof membershipFormSchema>>;
export type MembershipFormValues = z.output<ReturnType<typeof membershipFormSchema>>;
