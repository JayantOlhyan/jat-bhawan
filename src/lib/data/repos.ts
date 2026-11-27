import type {
  AdminRole,
  AdminUser,
  ApplicationStatus,
  AuditEntry,
  BookingQuote,
  Invitation,
  MembershipApplication,
  MembershipPlan,
  PageContent,
  Rate,
  Resource,
  ResourceKind,
  Verification,
  Booking,
  BookingSlot,
  BookingStatus,
  CommitteePost,
  Donation,
  DonationDisplay,
  DonationSource,
  DonationStatus,
  Fund,
  Member,
  MemberType,
  Paged,
  PublicDonation,
  Tier,
  TrustSettings,
} from "./types";

/**
 * Repository interfaces. Pages and components talk ONLY to these.
 * MockRepos implements them today; a SupabaseRepos must be a drop-in.
 */

export type ChangeTopic = "donations" | "bookings" | "members" | "committee" | "settings" | "resources" | "membership" | "content";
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
  /** online → "created"; upi_manual → "pending"; cash/cheque → "verified" with receipt. */
  create(input: NewDonationInput): Promise<Donation>;
  /** Marks verified and allocates the next receipt number for the FY. */
  verify(id: string, paymentRef?: string): Promise<Donation>;
  markFailed(id: string): Promise<Donation>;
  /** Never deletes. Reason is mandatory. */
  void(id: string, reason: string): Promise<Donation>;
  totalsByFund(now?: Date): Promise<FundTotals[]>;
  pendingCount(): Promise<number>;
}

export interface FundsRepo {
  list(): Promise<Fund[]>;
}

export interface TiersRepo {
  list(): Promise<Tier[]>;
}

export interface MemberQuery {
  search?: string;
  memberType?: MemberType;
}

export type MemberInput = Omit<Member, "id">;

export interface MembersRepo {
  get?(id: string): Promise<Member | null>;
  /** Public list: only consentDisplay members; phone removed unless phonePublic. */
  listPublic(query?: MemberQuery): Promise<Member[]>;
  list(): Promise<Member[]>;
  create(input: MemberInput): Promise<Member>;
  update(id: string, input: MemberInput): Promise<Member>;
}

export type CommitteeInput = Omit<CommitteePost, "id">;

export interface CommitteeRepo {
  /** Ordered by postRank; phone removed unless phonePublic. */
  listPublic(): Promise<CommitteePost[]>;
  list(): Promise<CommitteePost[]>;
  create(input: CommitteeInput): Promise<CommitteePost>;
  update(id: string, input: CommitteeInput): Promise<CommitteePost>;
}

export interface NewEnquiryInput {
  date: string;
  slot: BookingSlot;
  name: string;
  mobile: string;
  eventType: string;
  guests: number;
  message: string;
}

/** Public calendar entry: no names or contact details. */
export interface PublicBookingDay {
  date: string;
  /** Last day, inclusive (rooms can span nights). */
  dateTo?: string;
  resourceId?: string;
  units?: number;
  slot: BookingSlot;
  status: "confirmed" | "tentative";
}

export interface BookingRequestInput {
  resourceId: string;
  dateFrom: string;
  dateTo: string;
  slot: BookingSlot;
  units: number;
  name: string;
  mobile: string;
  email?: string;
  eventType?: string;
  guests?: number;
  message?: string;
}

export interface QuoteInput {
  resourceId: string;
  dateFrom: string;
  dateTo: string;
  slot: BookingSlot;
  units: number;
}

export interface BookingsRepo {
  /** confirmed + tentative slots between two dates (inclusive), no personal data. */
  publicCalendar(from: string, to: string, resourceId?: string): Promise<PublicBookingDay[]>;
  createEnquiry(input: NewEnquiryInput): Promise<Booking>;
  /** Price + availability for a request. Computed on the server only. */
  quote(input: QuoteInput): Promise<BookingQuote>;
  /** Public booking request: blocks the dates as "tentative" until the office confirms (online advance comes with Razorpay). Throws BookingConflictError. */
  request(input: BookingRequestInput): Promise<Booking>;
  /** Admin: direct booking (e.g. walk-in), any status. */
  createAdmin(input: BookingRequestInput & { status: BookingStatus; adminNote?: string }): Promise<Booking>;
  setNote(id: string, note: string): Promise<Booking>;
  list(): Promise<Booking[]>;
  /** Throws BookingConflictError when confirming an already-confirmed date + slot. */
  setStatus(id: string, status: BookingStatus): Promise<Booking>;
  newEnquiryCount(): Promise<number>;
}

export class BookingConflictError extends Error {
  constructor(message = "That date and slot is already confirmed for another booking.") {
    super(message);
    this.name = "BookingConflictError";
  }
}

export interface TrustSettingsRepo {
  get(): Promise<TrustSettings>;
  update(patch: Partial<TrustSettings>): Promise<TrustSettings>;
}

export type ResourceInput = Omit<Resource, "id">;
export type RateInput = Omit<Rate, "id">;

export interface ResourcesRepo {
  listPublic(kind?: ResourceKind): Promise<Resource[]>;
  getPublic(slug: string): Promise<Resource | null>;
  ratesPublic(resourceId?: string): Promise<Rate[]>;
  list(): Promise<Resource[]>;
  save(id: string | null, input: ResourceInput): Promise<Resource>;
  rates(resourceId: string): Promise<Rate[]>;
  saveRate(id: string | null, input: RateInput): Promise<Rate>;
  deleteRate(id: string): Promise<void>;
}

export type PlanInput = Omit<MembershipPlan, "id">;

export interface ApplicationInput {
  planId: string;
  name: string;
  nameHi?: string;
  fatherName: string;
  gotra?: string;
  village: string;
  dob?: string;
  address?: string;
  phone: string;
  email?: string;
  proposerName?: string;
  consentDisplay: boolean;
  /** Storage path from the upload endpoint. */
  photo?: string;
}

export interface MembershipRepo {
  plansPublic(): Promise<MembershipPlan[]>;
  plans(): Promise<MembershipPlan[]>;
  savePlan(id: string | null, input: PlanInput): Promise<MembershipPlan>;
  /** Public. Without online payment the application goes straight to "pending_approval" (fee collected offline / later online). */
  apply(input: ApplicationInput): Promise<{ id: string; status: ApplicationStatus }>;
  applications(status?: ApplicationStatus): Promise<MembershipApplication[]>;
  approve(id: string): Promise<Member>;
  reject(id: string, reason: string): Promise<MembershipApplication>;
  pendingCount(): Promise<number>;
}

export interface ContentRepo {
  all(): Promise<PageContent[]>;
  set(key: string, bodyHi: string, bodyEn: string): Promise<PageContent>;
  invitationPublic(slug: string): Promise<Invitation | null>;
  invitations(): Promise<Invitation[]>;
  saveInvitation(id: string | null, input: Omit<Invitation, "id">): Promise<Invitation>;
}

export interface AdminRepo {
  /** The signed-in admin (null in demo mode). */
  me(): Promise<AdminUser | null>;
  users(): Promise<AdminUser[]>;
  /** Invites by email if new, then sets role. */
  setUser(email: string, role: AdminRole): Promise<AdminUser>;
  removeUser(userId: string): Promise<void>;
  audit(limit?: number): Promise<AuditEntry[]>;
  saveFund(id: string | null, input: Omit<Fund, "id">): Promise<Fund>;
  saveTier(id: string | null, input: Omit<Tier, "id">): Promise<Tier>;
}

export interface VerifyRepo {
  lookup(code: string): Promise<Verification | null>;
}

/** Demo-only switches. Not part of the production schema. */
export interface DemoSettings {
  upiManual: boolean;
}

export interface DemoSettingsRepo {
  get(): Promise<DemoSettings>;
  set(patch: Partial<DemoSettings>): Promise<DemoSettings>;
}

export interface Repos {
  donations: DonationsRepo;
  funds: FundsRepo;
  tiers: TiersRepo;
  members: MembersRepo;
  committee: CommitteeRepo;
  bookings: BookingsRepo;
  trust: TrustSettingsRepo;
  demo: DemoSettingsRepo;
  resources: ResourcesRepo;
  membership: MembershipRepo;
  content: ContentRepo;
  admin: AdminRepo;
  verify: VerifyRepo;
  /** Change feed (future: Supabase Realtime). Fires for this tab and other tabs. */
  subscribe(topic: ChangeTopic, cb: () => void): Unsubscribe;
}
