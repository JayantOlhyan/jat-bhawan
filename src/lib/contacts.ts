import type { TrustSettings } from "./data/types";
import { real } from "./real";

/**
 * Who to call. The people are chosen in Admin → Committee ("Contact person"):
 * they are listed on the contact page, the home page and in the footer, and the
 * first of them (trust.contact) is the one number for places with room for just
 * one, unless Admin → Settings has an office number. "" when there is neither.
 */
type Phones = Pick<TrustSettings, "phone" | "whatsapp" | "contact">;

/** The office number to show: the one saved in Admin → Settings, else the first contact person's. */
export const officePhone = (trust: Pick<Phones, "phone" | "contact">) => real(trust.phone)?.trim() || trust.contact?.phone || "";

/** The WhatsApp number: Admin → Settings → WhatsApp, else the office phone. */
export const officeWhatsApp = (trust: Phones) => real(trust.whatsapp)?.trim() || officePhone(trust);

/**
 * The Trust's email. Admin → Settings → email overrides it; until a real one is
 * saved there (the database still holds the example address), this is shown.
 */
export const OFFICE_EMAIL = "jaatsabhanajafgarh@gmail.com";

/** The email to show: the one saved in Admin → Settings, else OFFICE_EMAIL. */
export const officeEmail = (saved?: string | null) => real(saved)?.trim() || OFFICE_EMAIL;

/** 9717871267 → "97178 71267", the way Indian mobile numbers are usually written. */
export const spacedMobile = (phone: string) => (/^\d{10}$/.test(phone) ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone);
