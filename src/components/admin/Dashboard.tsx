"use client";

import Link from "next/link";
import { useState } from "react";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { FundTotals } from "@/lib/data/repos";
import type { Fund, OutgoingMessage } from "@/lib/data/types";
import type { IntegrationStatus } from "@/lib/integrations";
import { formatINR } from "@/lib/money";
import { upiMissing } from "@/lib/schemas";
import { MessageRow } from "./MessagesLog";

type Counts = { donations: number; members: number; committee: number; bookings: number };

interface DashData {
  totals: FundTotals[];
  funds: Fund[];
  pending: number;
  enquiries: number;
  samples: Counts;
  messages: OutgoingMessage[];
  applications: number;
  bookingPayments: number;
  upiMissing: boolean;
}

export function Dashboard({ integrations: ix }: { integrations: IntegrationStatus }) {
  const data = useLiveQuery<DashData | null>(
    async (r) => {
      const [totals, funds, pending, enquiries, samples, messages, applications, trust, bookingPayments] = await Promise.all([
        r.donations.totalsByFund(),
        r.funds.listAll(),
        r.donations.pendingCount(),
        r.bookings.newEnquiryCount(),
        r.admin.sampleCounts(),
        r.admin.recentMessages(8),
        r.membership.pendingCount(),
        r.trust.get(),
        r.bookings.pendingPaymentCount(),
      ]);
      return { totals, funds, pending, enquiries, samples, messages, applications, bookingPayments, upiMissing: upiMissing(trust) };
    },
    [],
    ["donations", "bookings", "members", "committee", "settings", "membership"],
    null,
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [removed, setRemoved] = useState<Counts | null>(null);

  if (!data) return <p className="text-ink-soft">Loading…</p>;
  const sum = (k: keyof Omit<FundTotals, "fundId">) => data.totals.reduce((s, x) => s + x[k], 0);

  return (
    <div className="space-y-8">
      <h1 className="text-[2rem]">Dashboard</h1>

      {data.upiMissing && (
        <div role="alert" className="rounded-(--radius-card) border-2 border-error bg-error-tint p-4 text-error" data-testid="upi-missing">
          <p className="text-lg font-bold">UPI ID missing: donations are off</p>
          <p className="mt-1">Manual UPI is on, but there is no UPI ID, so the donate page asks people to call the office. Add the trust&apos;s UPI ID in <Link href="/admin/settings" className="font-semibold text-error">Settings</Link>.</p>
        </div>
      )}

      <nav aria-label="Add to the website" className="flex flex-wrap gap-2">
        {[
          ["/admin/news?new=news", "Add news"],
          ["/admin/news?new=article", "Add article"],
          ["/admin/members?new=1", "Add member"],
          ["/admin/committee?new=1", "Add committee member"],
          ["/admin/photos", "Add photos"],
        ].map(([href, label]) => <Link key={href} href={href} className="btn btn-outline">{label}</Link>)}
      </nav>

      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ["Today", "todayPaise"],
            ["This month", "monthPaise"],
            ["All time", "allTimePaise"],
          ] as const
        ).map(([label, key]) => (
          <div key={key} className="card p-4">
            <p className="text-ink-soft">{label}</p>
            <p className="text-2xl font-semibold tabular-nums text-maroon" data-testid={`total-${key}`}>{formatINR(sum(key))}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link href="/admin/donations?status=pending" className="card flex items-center justify-between p-4 no-underline hover:border-maroon">
          <span className="text-lg text-ink">Pending verifications</span>
          <span className={`rounded-full px-3 text-xl font-bold ${data.pending ? "bg-warn-tint text-warn" : "bg-sand text-ink-soft"}`}>{data.pending}</span>
        </Link>
        <Link href="/admin/bookings" className="card flex items-center justify-between p-4 no-underline hover:border-maroon">
          <span className="text-lg text-ink">Hall and room requests to call</span>
          <span className={`rounded-full px-3 text-xl font-bold ${data.enquiries ? "bg-warn-tint text-warn" : "bg-sand text-ink-soft"}`}>{data.enquiries}</span>
        </Link>
        <Link href="/admin/bookings?payments=pending" className="card flex items-center justify-between p-4 no-underline hover:border-maroon">
          <span className="text-lg text-ink">Booking payments to check</span>
          <span className={`rounded-full px-3 text-xl font-bold ${data.bookingPayments ? "bg-warn-tint text-warn" : "bg-sand text-ink-soft"}`}>{data.bookingPayments}</span>
        </Link>
        <Link href="/admin/membership" className="card flex items-center justify-between p-4 no-underline hover:border-maroon">
          <span className="text-lg text-ink">Membership applications</span>
          <span className={`rounded-full px-3 text-xl font-bold ${data.applications ? "bg-warn-tint text-warn" : "bg-sand text-ink-soft"}`}>{data.applications}</span>
        </Link>
      </section>

      <section className="card overflow-x-auto p-4">
        <h2 className="mb-3 font-sans text-xl font-semibold">Verified totals by fund</h2>
        <table className="w-full min-w-[32rem] text-left">
          <thead className="border-b border-line text-ink-soft">
            <tr>
              <th className="py-2 pr-4 font-semibold">Fund</th>
              <th className="py-2 pr-4 text-right font-semibold">Today</th>
              <th className="py-2 pr-4 text-right font-semibold">This month</th>
              <th className="py-2 text-right font-semibold">All time</th>
            </tr>
          </thead>
          <tbody>
            {data.totals.map((t) => (
              <tr key={t.fundId} className="border-b border-line/60">
                <td className="py-2 pr-4">{data.funds.find((f) => f.id === t.fundId)?.nameEn}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{formatINR(t.todayPaise)}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{formatINR(t.monthPaise)}</td>
                <td className="py-2 text-right tabular-nums">{formatINR(t.allTimePaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-sans text-xl font-semibold">Setup</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          <Status ok={ix.razorpay === "live"} warn={ix.razorpay === "test"} label="Online payments (Razorpay)">
            {ix.razorpay === "live" ? "Live keys" : ix.razorpay === "test" ? "Test mode: no real money moves" : ix.testPayments ? "Not set up: the built-in test dialog is used (development only)" : "Not set up: online donations are off"}
          </Status>
          <Status ok={ix.razorpayWebhook} label="Razorpay webhook">
            {ix.razorpayWebhook ? `Secret set. URL: ${ix.siteUrl}/api/razorpay/webhook` : "RAZORPAY_WEBHOOK_SECRET not set"}
          </Status>
          <Status ok={ix.whatsapp} label="WhatsApp receipts (PDF)">
            {ix.whatsapp ? "WhatsApp Cloud API connected" : "WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID not set"}
          </Status>
          <Status ok={ix.smsReceiptTemplate} label="SMS receipts (MSG91)">
            {ix.smsReceiptTemplate ? "MSG91 connected" : ix.sms ? "MSG91_RECEIPT_TEMPLATE_ID not set" : "MSG91_AUTH_KEY not set"}
          </Status>
          <Status ok={ix.whatsappBooking || ix.smsBookingTemplate} label="Booking confirmations">
            {ix.whatsappBooking || ix.smsBookingTemplate ? "Sent when a booking is confirmed" : "No booking template set (optional)"}
          </Status>
        </ul>
        <p className="text-[0.9rem] text-ink-soft">Keys live in the hosting environment variables (see .env.example). Manual UPI, the UPI id and trust details are in <Link href="/admin/settings">Settings</Link>.</p>
      </section>

      <section className="card p-4">
        <h2 className="mb-2 font-sans text-xl font-semibold">Recent messages</h2>
        {data.messages.length ? <ul>{data.messages.map((m) => <MessageRow key={m.id} m={m} />)}</ul> : <p className="text-ink-soft">No receipts or confirmations sent yet.</p>}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-sans text-xl font-semibold">Sample data</h2>
        {removed && (
          <p role="status" className="rounded-md border border-success bg-success-tint p-3 text-success">
            Removed {removed.donations} donations, {removed.members} members, {removed.committee} committee posts and {removed.bookings} bookings.
          </p>
        )}
        {Object.values(data.samples).some(Boolean) ? (
          <>
            <p>
              The site still holds the demo&apos;s sample records: {data.samples.donations} donations, {data.samples.members} members,{" "}
              {data.samples.committee} committee posts and {data.samples.bookings} bookings. Remove them before launch. Real records you added are kept.
            </p>
            {confirmReset ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary bg-error"
                  onClick={async () => {
                    setRemoved(await getRepos().admin.removeSampleData());
                    setConfirmReset(false);
                  }}
                >
                  Yes, delete all sample records permanently
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setConfirmReset(false)}>Cancel</button>
              </div>
            ) : (
              <button type="button" className="btn btn-quiet" onClick={() => setConfirmReset(true)}>Remove sample data…</button>
            )}
          </>
        ) : (
          <p className="text-ink-soft">No sample records left: everything on the site is real data.</p>
        )}
      </section>
    </div>
  );
}

function Status({ ok, warn = false, label, children }: { ok: boolean; warn?: boolean; label: string; children: React.ReactNode }) {
  const tone = ok ? "border-success bg-success-tint text-success" : warn ? "border-warn bg-warn-tint text-warn" : "border-line bg-sand text-ink-soft";
  return (
    <li className="rounded-md border border-line p-3">
      <p className="flex items-center gap-2 font-semibold">
        <span className={`rounded border px-2 text-[0.8rem] ${tone}`}>{ok ? "On" : warn ? "Test" : "Off"}</span>
        {label}
      </p>
      <p className="mt-1 text-[0.9rem] break-words text-ink-soft">{children}</p>
    </li>
  );
}
