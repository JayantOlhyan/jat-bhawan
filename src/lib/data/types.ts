/**
 * Row types. These mirror the future Postgres schema (snake_case columns map
 * 1:1 to these camelCase fields). Money is always integer paise.
 */

export type ISODateTime = string; // e.g. "2026-11-12T10:15:00.000Z"
export type ISODate = string; // e.g. "2026-12-08"

export type DonationDisplay = "full" | "hide_amount" | "anonymous";
export type DonationSource = "online" | "cash" | "cheque" | "upi_manual" | "legacy";
export type DonationStatus = "created" | "pending" | "verified" | "failed" | "void";

export interface Donation {
  id: string;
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
  status: DonationStatus;
  receiptNo?: string;
  /** Gateway payment id, cheque no., UTR, or cash book ref. */
  paymentRef?: string;
  voidReason?: string;
  donatedAt: ISODateTime;
  verifiedAt?: ISODateTime;
}

export interface Fund {
  id: string;
  slug: string;
  nameHi: string;
  nameEn: string;
  sortOrder: number;
}

export interface Tier {
  id: string;
  nameHi: string;
  nameEn: string;
  minAmountPaise: number;
  sortOrder: number;
}

export type MemberType = "life" | "general" | "founder" | "honorary";

export interface Member {
  id: string;
  memberNo?: string;
  email?: string;
  validTill?: ISODate;
  cardCode?: string;
  isActive?: boolean;
  name: string;
  nameHi?: string;
  fatherName: string;
  gotra: string;
  village: string;
  memberType: MemberType;
  photo?: string;
  phone?: string;
  phonePublic: boolean;
  consentDisplay: boolean;
}

export interface CommitteePost {
  id: string;
  postHi: string;
  postEn: string;
  postRank: number;
  name: string;
  nameHi?: string;
  fatherName: string;
  photo?: string;
  termLabel: string;
  phone?: string;
  phonePublic: boolean;
}

export type BookingSlot = "full" | "morning" | "evening" | "night";
export type BookingStatus = "enquiry" | "hold" | "tentative" | "confirmed" | "rejected" | "cancelled" | "expired";

export interface Booking {
  id: string;
  bookingNo?: string;
  /** null for legacy hall enquiries made before resources existed. */
  resourceId?: string;
  /** First day (inclusive). */
  date: ISODate;
  /** Last day (inclusive); equals `date` for halls. */
  dateTo?: ISODate;
  units?: number;
  totalPaise?: number;
  advancePaise?: number;
  email?: string;
  adminNote?: string;
  holdExpiresAt?: ISODateTime;
  slot: BookingSlot;
  status: BookingStatus;
  name: string;
  mobile: string;
  eventType: string;
  guests: number;
  message: string;
  createdAt: ISODateTime;
}

export interface TrustSettings {
  pan?: string;
  reg80gNo?: string;
  reg80gValidTill?: ISODate;
  upiId?: string;
  gatewayMode?: "razorpay" | "upi_manual";
  bookingHoldMinutes?: number;
  nameHi: string;
  nameEn: string;
  regNo: string;
  addressHi: string;
  addressEn: string;
  has80g: boolean;
  receiptPrefix: string;
  phone: string;
  email: string;
}

/** Equivalent of the future `public_donations` view. No contact fields. */
export interface PublicDonation {
  id: string;
  fundId: string;
  /** null when the donor chose to hide the amount. */
  amountPaise: number | null;
  /** null when anonymous. Render as "गुप्त दान / Anonymous". */
  donorName: string | null;
  donorFatherName: string | null;
  donorVillage: string | null;
  anonymous: boolean;
  /** null when the amount is hidden (a tier would reveal its range). */
  tierId: string | null;
  donatedAt: ISODateTime;
  fy: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

// ───────── Halls & rooms ─────────

export type ResourceKind = "hall" | "room";

export interface Resource {
  id: string;
  kind: ResourceKind;
  slug: string;
  nameHi: string;
  nameEn: string;
  descriptionHi?: string;
  descriptionEn?: string;
  /** Guests for a hall, persons per room for a room type. */
  capacity?: number;
  /** Number of identical rooms of this type (halls: 1). */
  units: number;
  facilitiesHi: string[];
  facilitiesEn: string[];
  rulesHi?: string;
  rulesEn?: string;
  isActive: boolean;
  sortOrder: number;
  /** Public URLs, in display order. */
  photos: string[];
}

export interface Rate {
  id: string;
  resourceId: string;
  slot: BookingSlot;
  amountPaise: number;
  advancePercent: number;
  depositPaise: number;
  validFrom?: ISODate;
  validTo?: ISODate;
  labelHi?: string;
  labelEn?: string;
}

export interface BookingQuote {
  resourceId: string;
  slot: BookingSlot;
  dateFrom: ISODate;
  dateTo: ISODate;
  units: number;
  /** Nights for rooms, days for halls. */
  periods: number;
  totalPaise: number;
  advancePaise: number;
  depositPaise: number;
  available: boolean;
}

// ───────── Membership ─────────

export interface MembershipPlan {
  id: string;
  memberType: MemberType;
  nameHi: string;
  nameEn: string;
  feePaise: number;
  /** null = lifetime */
  validityMonths: number | null;
  isActive: boolean;
  sortOrder: number;
}

export type ApplicationStatus = "draft" | "pending_payment" | "pending_approval" | "approved" | "rejected";

export interface MembershipApplication {
  id: string;
  planId: string;
  status: ApplicationStatus;
  name: string;
  nameHi?: string;
  fatherName: string;
  gotra?: string;
  village: string;
  dob?: ISODate;
  address?: string;
  phone: string;
  email?: string;
  photo?: string;
  proposerName?: string;
  consentDisplay: boolean;
  decidedBy?: string;
  decidedAt?: ISODateTime;
  rejectReason?: string;
  memberId?: string;
  createdAt: ISODateTime;
}

// ───────── Content & admin ─────────

export interface PageContent {
  key: string;
  bodyHi: string;
  bodyEn: string;
}

export interface Invitation {
  id: string;
  slug: string;
  titleHi: string;
  titleEn: string;
  bodyHi: string;
  bodyEn: string;
  eventAt: ISODateTime;
  venueHi: string;
  venueEn: string;
  mapUrl?: string;
  cover?: string;
  isPublished: boolean;
}

export type AdminRole = "super" | "approver" | "viewer";

export interface AdminUser {
  userId: string;
  email: string;
  role: AdminRole;
}

export interface AuditEntry {
  id: number;
  actor: string;
  tableName: string;
  rowId: string;
  action: string;
  at: ISODateTime;
  before?: unknown;
  after?: unknown;
}

export interface Verification {
  kind: "certificate" | "member";
  code: string;
  ref: string;
  name: string | null;
  at: ISODateTime;
}
