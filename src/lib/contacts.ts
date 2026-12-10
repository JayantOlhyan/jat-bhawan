import { CORE_COMMITTEE } from "./committee";
import type { CommitteePost } from "./data/types";
import { real } from "./real";

/**
 * The two people to call about the Bhawan: the President and the Senior Vice
 * President, with the numbers from the committee board (src/lib/committee.ts).
 * Shown on the contact page, the home page and in the footer.
 */
export const CONTACT_PEOPLE: readonly CommitteePost[] = CORE_COMMITTEE.filter((c) => c.postRank === 1 || c.postRank === 2);

/**
 * The Trust's email. Admin → Settings → email overrides it; until a real one is
 * saved there (the database still holds the example address), this is shown.
 */
export const OFFICE_EMAIL = "jaatsabhanajafgarh@gmail.com";

/** The email to show: the one saved in Admin → Settings, else OFFICE_EMAIL. */
export const officeEmail = (saved?: string | null) => real(saved)?.trim() || OFFICE_EMAIL;

/** 9717871267 → "97178 71267", the way Indian mobile numbers are usually written. */
export const spacedMobile = (phone: string) => (/^\d{10}$/.test(phone) ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone);
