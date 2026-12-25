import type { FormGuard } from "../abuse/form-guard";
import type { InvitationInput } from "../invitations";
import type { RoomAvailability } from "../rooms";
import type {
  Booking,
  BookingPayment,
  BookingPayView,
  BookingRates,
  BookingSlot,
  BookingStatus,
  CommitteePost,
  ContentOverride,
  Donation,
  DonationDisplay,
  DonationSource,
  DonationStatus,
  Fund,
  Hall,
  Invitation,
  Member,
  MemberCard,
  MemberType,
  MembershipApplication,
  MembershipPlan,
  OutgoingMessage,
  Paged,
  PublicDonation,
  ReceiptCheck,
  SitePhoto,
  Tier,
  TrustSettings,
} from "./types";

/**
 * Repository interfaces. Pages and components talk ONLY to these.
 * On the server, SupabaseRepos (secret key) implements them; in the browser,
 * HttpRepos forwards each call to /api/rpc, which allows public methods to
 * everyone and admin methods only to a signed-in admin (see src/lib/data/rpc.ts).
 */

export type ChangeTopic = "donations" | "bookings" | "members" | "committee" | "settings" | "content" | "membership";
export type Unsubscribe = () => void;

export interface PublicDonationQuery {
  search?: string;
  fundId?: string;
  fy?: string;
  /** a tier id, or "private" for hidden-amount donations */
  tierId?: string;
  page?: number;
  pageSize?: number;
  /** "newest" (default) or "tier": tier order, then amount, then newest. */
  sort?: "newest" | "tier";
}

export interface AdminDonationFilter {
  search?: string;
  status?: DonationStatus;
  source?: DonationSource;
  fundId?: string;
  fy?: string;
}

export interface NewDonationInput {
  fundId: string;
  amountPaise: number;
  donorName: string;
  donorFatherName: string;
  donorVillage: string;
  donorGotra?: string;
  donorMobile: string;
  donorEmail?: string;
  donorPan?: string;
  display: DonationDisplay;
  source: DonationSource;
  paymentRef?: string;
  donatedAt?: string;
}

export interface FundTotals {
  fundId: string;
  todayPaise: number;
  monthPaise: number;
  allTimePaise: number;
}

export interface DonationsRepo {
  /** Public projection, newest first. */
  latestPublic(limit: number): Promise<PublicDonation[]>;
  listPublic(query: PublicDonationQuery): Promise<Paged<PublicDonation>>;
  /** Count of public donations per tier id (plus "private"). */
  publicTierCounts(query?: Omit<PublicDonationQuery, "tierId" | "page" | "pageSize" | "sort">): Promise<Record<string, number>>;
  /** Top public donations per tier for highlights. */
  publicTopByTier(perTier: number): Promise<Record<string, PublicDonation[]>>;
  publicFinancialYears(): Promise<string[]>;

  // Admin / owner-only
  list(filter?: AdminDonationFilter): Promise<Donation[]>;
  get(id: string): Promise<Donation | null>;
  /** Receipt-safe view of one donation (no PAN/email; mobile masked). Public, by unguessable id. */
  getReceipt(id: string): Promise<Donation | null>;
  /** online → "created"; upi_manual → "pending"; cash/cheque → "verified" with receipt. */
  create(input: NewDonationInput): Promise<Donation>;
  /** Marks verified and allocates the next receipt number for the FY. */
  verify(id: string, paymentRef?: string): Promise<Donation>;
  markFailed(id: string): Promise<Donation>;
  /** A receipt number (JBN/2026-27/0001, LIST-0235) for /verify; null when there is no such receipt. */
  checkReceipt(receiptNo: string): Promise<ReceiptCheck | null>;
  /** English spellings of the name and village; empty clears one (English pages then transliterate). */
  setEnglish(id: string, names: { nameEn?: string; villageEn?: string }): Promise<Donation>;
  /** Never deletes. Reason is mandatory. */
  void(id: string, reason: string): Promise<Donation>;
  totalsByFund(now?: Date): Promise<FundTotals[]>;
  pendingCount(): Promise<number>;
  /** Receipt messages sent (or attempted) for one donation, newest first. */
  messages(id: string): Promise<OutgoingMessage[]>;
}

export type FundInput = Omit<Fund, "id">;
export type TierInput = Omit<Tier, "id">;

export interface FundsRepo {
  /** Active funds only (the donate form). */
  list(): Promise<Fund[]>;
  /** Every fund, active or not (admin and history). */
  listAll(): Promise<Fund[]>;
  create(input: FundInput): Promise<Fund>;
  update(id: string, input: FundInput): Promise<Fund>;
}

export interface TiersRepo {
  list(): Promise<Tier[]>;
  create(input: TierInput): Promise<Tier>;
  update(id: string, input: TierInput): Promise<Tier>;
  remove(id: string): Promise<void>;
}

export interface MemberQuery {
  search?: string;
  memberType?: MemberType;
}

export type MemberInput = Omit<Member, "id">;

export interface MembersRepo {
  /** Public list: only consentDisplay members; phone removed unless phonePublic. */
  listPublic(query?: MemberQuery): Promise<Member[]>;
  list(): Promise<Member[]>;
  create(input: MemberInput): Promise<Member>;
  update(id: string, input: MemberInput): Promise<Member>;
  remove(id: string): Promise<void>;
}

export type CommitteeInput = Omit<CommitteePost, "id">;

export interface CommitteeRepo {
  /** Ordered by postRank; phone removed unless phonePublic. */
  listPublic(): Promise<CommitteePost[]>;
  list(): Promise<CommitteePost[]>;
  create(input: CommitteeInput): Promise<CommitteePost>;
  update(id: string, input: CommitteeInput): Promise<CommitteePost>;
  remove(id: string): Promise<void>;
}

export interface NewEnquiryInput {
  date: string;
  slot: BookingSlot;
  /** The hall asked for; null or left out: either hall. Always null for guest rooms. */
  hall?: Hall | null;
  name: string;
  mobile: string;
  eventType: string;
  guests: number;
  message: string;
  /** Guest rooms only (dropped for a hall). */
  rooms?: number | null;
  nights?: number | null;
}

/** Public calendar entry for a hall booking (never guest rooms): no names or contact details. */
export interface PublicBookingDay {
  date: string;
  slot: BookingSlot;
  /** null only on a tentative booking whose hall is not chosen yet. */
  hall: Hall | null;
  status: "confirmed" | "tentative";
}

export interface BookingsRepo {
  /** confirmed + tentative hall slots between two dates (inclusive), no personal data; guest rooms left out. */
  publicCalendar(from: string, to: string): Promise<PublicBookingDay[]>;
  /** Guest rooms booked per night between two dates (inclusive), confirmed bookings only; no personal data. */
  publicRooms(from: string, to: string): Promise<RoomAvailability>;
  /** `guard` is the public form's bot check (checked and dropped by /api/rpc). */
  createEnquiry(input: NewEnquiryInput, guard?: FormGuard): Promise<Booking>;
  list(): Promise<Booking[]>;
  /** Office entry (phone or walk-in booking), any status. Same clash rule as setStatus. */
  createAdmin(input: AdminBookingInput): Promise<Booking>;
  /**
   * Throws BookingConflictError when confirming a hall that is already confirmed
   * for the date + slot, and InputError(HALL_REQUIRED) when confirming a hall
   * booking that has no hall. Guest rooms: InputError(ROOMS_REQUIRED) without a
   * number of rooms and nights, InputError(ROOMS_FULL) when a night has too few free.
   */
  setStatus(id: string, status: BookingStatus): Promise<Booking>;
  /** Office fields: note, agreed amount, advance received; also date/slot/hall changes. */
  updateDetails(id: string, patch: BookingDetailsPatch): Promise<Booking>;
  remove(id: string): Promise<void>;
  newEnquiryCount(): Promise<number>;
  messages(id: string): Promise<OutgoingMessage[]>;

  // Advance payment (migration 0021): the office asks, the customer pays by UPI
  // on a private page and enters the UTR, the office checks the bank statement.
  getRates(): Promise<BookingRates>;
  setRates(rates: BookingRates): Promise<BookingRates>;
  /** Saves the agreed rent and the advance wanted, makes the private link, and holds an enquiry as tentative. */
  askAdvance(id: string, amountPaise: number, duePaise: number): Promise<Booking>;
  /** Adds the payment to the booking's advance. Idempotent. */
  verifyPayment(id: string, actor: string): Promise<BookingPayment>;
  rejectPayment(id: string, actor: string, reason: string): Promise<BookingPayment>;
  pendingPaymentCount(): Promise<number>;
  /** Server only (not in rpc.ts): the page behind the private link, or null. */
  payView(token: string): Promise<BookingPayView | null>;
  /** Server only: /api/booking/pay. The amount is what is still due. */
  submitPayment(token: string, utr: string): Promise<BookingPayment>;
}

export interface AdminBookingInput extends NewEnquiryInput {
  status: BookingStatus;
  adminNote?: string;
  amountPaise?: number | null;
  advancePaise?: number | null;
}

export interface BookingDetailsPatch {
  date?: string;
  slot?: BookingSlot;
  /** A guest-room booking has no hall: setting one is refused (InputError). */
  hall?: Hall | null;
  rooms?: number | null;
  nights?: number | null;
  adminNote?: string;
  amountPaise?: number | null;
  advancePaise?: number | null;
}

/** A request the data rules refuse (bad input or wrong state): a 4xx, not a server fault. */
/** InputError message for a UPI reference already used by another live donation. */
export const DUPLICATE_UTR = "DUPLICATE_UTR";
/** InputError message for confirming a hall booking that has no hall yet (migration 0018). */
export const HALL_REQUIRED = "HALL_REQUIRED";

/** InputError messages raised by migration 0021. */
export const ROOMS_REQUIRED = "ROOMS_REQUIRED";
export const ROOMS_FULL = "ROOMS_FULL";
export const BOOKING_CODES = [
  HALL_REQUIRED, DUPLICATE_UTR, ROOMS_REQUIRED, ROOMS_FULL,
  "BOOKING_CLOSED", "ADVANCE_AMOUNT", "ADVANCE_ALREADY_PAID", "PAYMENT_PENDING", "PAYMENT_DECIDED", "REASON_REQUIRED",
] as const;

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

export class BookingConflictError extends Error {
  constructor(message = "That hall is already confirmed for another booking on this date and slot.") {
    super(message);
    this.name = "BookingConflictError";
  }
}

export interface TrustSettingsRepo {
  get(): Promise<TrustSettings>;
  update(patch: Partial<TrustSettings>): Promise<TrustSettings>;
}

export interface ContentRepo {
  /** Every override for one locale, as { dotted.key: value }. Public (it is page text). */
  overrides(locale: "hi" | "en"): Promise<Record<string, string>>;
  listAll(): Promise<ContentOverride[]>;
  /** Saves an override; an empty value removes it (the built-in text returns). */
  set(locale: "hi" | "en", key: string, value: string): Promise<void>;
}

export type PhotoInput = Omit<SitePhoto, "id">;

export interface PhotosRepo {
  /** Visible photos in order (gallery). */
  listPublic(): Promise<SitePhoto[]>;
  listAll(): Promise<SitePhoto[]>;
  /** Uploaded photos: `src` is the public Storage URL returned by the upload route. */
  create(id: string, input: PhotoInput): Promise<SitePhoto>;
  update(id: string, input: PhotoInput): Promise<SitePhoto>;
  remove(id: string): Promise<void>;
}

export interface InvitationsRepo {
  /** A published invitation by its slug, or null (unknown, unpublished or a malformed slug). */
  getPublic(slug: string): Promise<Invitation | null>;
  /** Every invitation, drafts included, by event date (newest first). */
  list(): Promise<Invitation[]>;
  /** Creates (id null) or updates. Throws InputError for bad input or a slug already in use. */
  save(id: string | null, input: InvitationInput): Promise<Invitation>;
  remove(id: string): Promise<void>;
}

export type MembershipPlanInput = Omit<MembershipPlan, "id">;

export interface NewApplicationInput {
  planId: string;
  name: string;
  nameHi?: string;
  fatherName: string;
  gotra: string;
  village: string;
  address: string;
  dob?: string;
  mobile: string;
  email?: string;
  photoPath?: string;
  proposerName: string;
  consentDisplay: boolean;
  /** UTR when the fee was paid by UPI QR. */
  paymentRef?: string;
}

export interface MembershipRepo {
  /** Active plans, for the public form. */
  plansPublic(): Promise<MembershipPlan[]>;
  plans(): Promise<MembershipPlan[]>;
  savePlan(id: string | null, input: MembershipPlanInput): Promise<MembershipPlan>;
  /** Public: saves an application as pending approval. Fee is taken from the plan, never from the browser. */
  apply(input: NewApplicationInput): Promise<{ id: string }>;
  applications(status?: MembershipApplication["status"]): Promise<MembershipApplication[]>;
  /** Short-lived signed URL for an applicant's private photo. */
  photoUrl(path: string): Promise<string | null>;
  /** Creates the member (number, card code, validity) and publishes the photo. Idempotent. */
  approve(id: string, actor: string): Promise<Member>;
  reject(id: string, actor: string, reason: string): Promise<MembershipApplication>;
  pendingCount(): Promise<number>;
  /** Approval messages (member number + card) sent to one member, newest first. */
  messages(memberId: string): Promise<OutgoingMessage[]>;
  /** Public: the card/verify view by card code, or null. */
  card(code: string): Promise<MemberCard | null>;
}

export interface AdminRepo {
  /** Deletes every row flagged as demo sample data (before launch). */
  removeSampleData(): Promise<{ donations: number; members: number; committee: number; bookings: number }>;
  sampleCounts(): Promise<{ donations: number; members: number; committee: number; bookings: number }>;
  /** Last outgoing messages across the site. */
  recentMessages(limit: number): Promise<OutgoingMessage[]>;
}

export interface Repos {
  donations: DonationsRepo;
  funds: FundsRepo;
  tiers: TiersRepo;
  members: MembersRepo;
  committee: CommitteeRepo;
  bookings: BookingsRepo;
  trust: TrustSettingsRepo;
  content: ContentRepo;
  photos: PhotosRepo;
  admin: AdminRepo;
  membership: MembershipRepo;
  invitations: InvitationsRepo;
  /** Change feed (Supabase Realtime broadcast "jb-changes"). Fires for every browser. */
  subscribe(topic: ChangeTopic, cb: () => void): Unsubscribe;
}
