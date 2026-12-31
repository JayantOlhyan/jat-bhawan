/**
 * Row types. These mirror the future Postgres schema (snake_case columns map
 * 1:1 to these camelCase fields). Money is always integer paise.
 */

import type { NewsKind } from "../news";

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
  /** English spellings set by the office; English pages prefer them to a transliteration. */
  donorNameEn?: string;
  donorVillageEn?: string;
  /** Imported from the printed register: its date is a stand-in, not when it was given. */
  isLegacy?: boolean;
  /** The printed register's number, for imported rows. */
  registerNo?: number;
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
  /** Inactive funds stay on old donations but are not offered on the donate form. */
  active?: boolean;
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
  /** Off: the public list leaves out the name (and father's name) or the photo. In public lists the hidden part is already blank. */
  showName: boolean;
  showPhoto: boolean;
  /** Set for members who joined through an approved application (or numbered by the office). */
  memberNo?: string;
  email?: string;
  /** Last day of membership; absent = lifetime. */
  validTill?: ISODate;
  /** Unguessable code for the member card page; admin-only, never in public lists. */
  cardCode?: string;
}

export interface MembershipPlan {
  id: string;
  memberType: MemberType;
  nameHi: string;
  nameEn: string;
  feePaise: number;
  /** Absent = lifetime. */
  validityMonths?: number;
  active: boolean;
  sortOrder: number;
}

export type ApplicationStatus = "pending_approval" | "approved" | "rejected";

export interface MembershipApplication {
  id: string;
  planId: string;
  status: ApplicationStatus;
  name: string;
  nameHi?: string;
  fatherName: string;
  gotra: string;
  village: string;
  address: string;
  dob?: ISODate;
  mobile: string;
  email?: string;
  /** Path in the private "applications" bucket. */
  photoPath?: string;
  proposerName: string;
  consentDisplay: boolean;
  feePaise: number;
  paymentSource?: "upi_manual" | "cash" | "online" | "none";
  paymentRef?: string;
  decidedBy?: string;
  decidedAt?: ISODateTime;
  rejectReason?: string;
  memberId?: string;
  createdAt: ISODateTime;
}

/** What the public card / verify page shows. */
/** What /verify may say about a receipt number: nothing the donor wall does not already show. */
export interface ReceiptCheck {
  receiptNo: string;
  status: "verified" | "void";
  donatedAt: ISODateTime;
  fundId: string;
  /** null when the donor chose to stay anonymous. */
  donorName: string | null;
  donorNameEn: string | null;
  /** null unless the donor chose to show the amount. */
  amountPaise: number | null;
  legacy: boolean;
}

export interface MemberCard {
  memberNo: string;
  name: string;
  nameHi?: string;
  fatherName: string;
  village: string;
  gotra: string;
  memberType: MemberType;
  photo?: string;
  validTill?: ISODate;
  active: boolean;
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
  /** On the website at all. */
  visible: boolean;
  /** Off: the public list leaves out the name (and father's name) or the photo. In public lists the hidden part is already blank. */
  showName: boolean;
  showPhoto: boolean;
  /** Shown on the home page. */
  onHome: boolean;
  /** Listed under "Phone" on the contact page, the home page and the footer. */
  isContact: boolean;
}

/** The first contact person with a public number; takes donations too large to give online. */
export interface OfficeContact {
  /** "" when the name is not shown: use the post. */
  name: string;
  nameHi: string;
  postHi: string;
  postEn: string;
  /** 10 digits. */
  phone: string;
}

export type BookingSlot = "full" | "morning" | "evening";
/** The Bhawan's two halls, 400 guests each. Guest rooms are not a hall (see ROOMS_EVENT). */
export type Hall = "ground" | "basement";
export type BookingStatus = "enquiry" | "tentative" | "confirmed" | "rejected" | "cancelled";

export interface Booking {
  id: string;
  date: ISODate;
  slot: BookingSlot;
  /**
   * The hall booked, or on an enquiry the hall asked for. null: a guest-room
   * booking, or a hall enquiry for either hall that has no hall yet (it needs
   * one before it can be confirmed).
   */
  hall: Hall | null;
  status: BookingStatus;
  name: string;
  mobile: string;
  eventType: string;
  guests: number;
  message: string;
  /** Office-only fields. */
  adminNote?: string;
  amountPaise?: number | null;
  /** Advance received so far. */
  advancePaise?: number | null;
  /** Guest rooms only: how many, for how many nights from `date`. null on an enquiry from before they were recorded. */
  rooms?: number | null;
  nights?: number | null;
  /** Total advance the office asked for; null until it asks. */
  advanceDuePaise?: number | null;
  /** Tentative only: when the slot stops being kept for this customer (see isHeld in src/lib/holds.ts). */
  holdExpiresAt?: ISODateTime | null;
  /** The customer's private page, /booking/<token>; made with an online hold, or when an advance is asked for. */
  payToken?: string | null;
  /** UPI payments the customer reported, newest first (admin list only). */
  payments?: BookingPayment[];
  createdAt: ISODateTime;
}

/** One UTR a customer entered for a booking's advance; the office checks it against the bank statement. */
export interface BookingPayment {
  id: string;
  bookingId: string;
  amountPaise: number;
  paymentRef: string;
  status: "pending" | "verified" | "rejected";
  rejectReason?: string;
  decidedBy?: string;
  decidedAt?: ISODateTime;
  createdAt: ISODateTime;
}

/** Office-only: number of guest rooms and the usual rates (null = not set yet). */
export interface BookingRates {
  roomsTotal: number;
  hallFullPaise: number | null;
  /** Morning or evening. */
  hallHalfPaise: number | null;
  /** One room, one night. */
  roomNightPaise: number | null;
  /** Usual advance, as a percentage of the rent. */
  advancePercent: number | null;
  /** Hours an online request keeps its slot while the office calls; 0 = online requests hold nothing. */
  requestHoldHours: number;
  /** Hours the customer has to pay once the advance is asked for. */
  payHoldHours: number;
}

/** What the customer's private page shows. No office note, and the mobile is left out. */
export interface BookingPayView {
  name: string;
  date: ISODate;
  slot: BookingSlot;
  hall: Hall | null;
  eventType: string;
  rooms: number | null;
  nights: number | null;
  status: BookingStatus;
  amountPaise: number | null;
  advanceDuePaise: number;
  advancePaise: number;
  /** The slot is being kept for them right now, and until when (null: no deadline, e.g. a payment is being checked). */
  held: boolean;
  holdUntil: ISODateTime | null;
  /** False when the hall or rooms went to another booking: nobody is asked to pay then. */
  available: boolean;
  lastPayment: Pick<BookingPayment, "status" | "paymentRef" | "amountPaise"> | null;
}

export interface TrustSettings {
  nameHi: string;
  nameEn: string;
  regNo: string;
  addressHi: string;
  addressEn: string;
  has80g: boolean;
  receiptPrefix: string;
  phone: string;
  email: string;
  /** Office WhatsApp number, 10 digits. Empty: WhatsApp buttons open a share sheet. */
  whatsapp?: string;
  /** UPI id shown on the donate page when manual UPI is on. */
  upiId?: string;
  /** Manual UPI (QR + UTR, verified by the office) instead of the online gateway. */
  upiManual?: boolean;
  /** Name and designation printed on receipts. */
  signatory?: string;
  /** Off: receipts carry the sample watermark (before launch). */
  receiptsLive?: boolean;
  /** Google Maps link; empty: a map search for the Bhawan. */
  mapUrl?: string;
  /** Read only, from the committee (Admin → Committee → "Contact person"). */
  contact?: OfficeContact;
}

export interface SitePhoto {
  id: string;
  section: string;
  /** /photos/x.webp for bundled photos, or a Supabase Storage URL for uploads. */
  src: string;
  width: number;
  height: number;
  focus?: string;
  sortOrder: number;
  visible: boolean;
  onHallPage: boolean;
}

/** A digital invitation; every word is written by the office in Admin → Invitations. */
export interface Invitation {
  id: string;
  /** Web address part: /hi/invite/<slug>. */
  slug: string;
  titleHi: string;
  titleEn: string;
  bodyHi: string;
  bodyEn: string;
  /** ISO instant; shown in IST. */
  eventAt: string;
  venueHi: string;
  venueEn: string;
  mapUrl?: string;
  /** Cover photo URL (Storage upload). */
  cover?: string;
  isPublished: boolean;
  updatedAt: string;
}

/** A news item or article, written by the office in Admin → News. */
export interface NewsPost {
  id: string;
  /** Web address part: /hi/news/<slug>. */
  slug: string;
  kind: NewsKind;
  /** Either language may be empty: the page then shows the other (newsText in src/lib/news.ts). */
  titleHi: string;
  titleEn: string;
  bodyHi: string;
  bodyEn: string;
  /** Blank in public reads when showAuthor is off. */
  author: string;
  showAuthor: boolean;
  cover?: string;
  /** More photos, shown under the text. */
  images: string[];
  date: ISODate;
  isPublished: boolean;
  updatedAt: ISODateTime;
}

export type NotificationChannel = "whatsapp" | "sms";
export type NotificationStatus = "sent" | "failed" | "skipped";

export interface OutgoingMessage {
  id: string;
  kind: "receipt" | "booking_confirmed" | "member_approved";
  donationId?: string;
  bookingId?: string;
  memberId?: string;
  channel: NotificationChannel;
  toNumber: string;
  status: NotificationStatus;
  providerRef?: string;
  error?: string;
  createdAt: ISODateTime;
}

/** One admin override of a UI string, keyed by its dotted messages path. */
export interface ContentOverride {
  locale: "hi" | "en";
  key: string;
  value: string;
  updatedAt: ISODateTime;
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
  /** Office-set English spellings, or null (then English pages transliterate). */
  donorNameEn: string | null;
  donorVillageEn: string | null;
  /** From the printed register: show "Old register", not the date; never in the ticker or a FY. */
  legacy: boolean;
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
