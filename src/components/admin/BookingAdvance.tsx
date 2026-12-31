"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/ui/Field";
import { advanceLeft, usualAdvance, usualRent } from "@/lib/advance";
import { getRepos } from "@/lib/data";
import type { Booking, BookingPayment, BookingRates, TrustSettings } from "@/lib/data/types";
import { formatDay, whatsappLink } from "@/lib/format";
import { formatINR } from "@/lib/money";

const PAY_STYLE: Record<BookingPayment["status"], string> = {
  pending: "border-warn bg-warn-tint text-warn",
  verified: "border-success bg-success-tint text-success",
  rejected: "border-error bg-error-tint text-error",
};
const PAY_LABEL: Record<BookingPayment["status"], string> = { pending: "check in bank", verified: "received", rejected: "not found" };

/** The live site's address when it is set, so a link made on a preview still opens the real page. */
const payUrl = (token: string) => `${(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, "")}/hi/booking/${token}`;

/** The message the office sends from its own WhatsApp; Hindi, like the other customer messages. */
const askMessage = (b: Booking) =>
  `नमस्ते ${b.name} जी, जाट भवन, नजफगढ़ में ${formatDay("hi", b.date)} की आपकी बुकिंग के लिए ${formatINR(advanceLeft(b))} अग्रिम देना है। विवरण और भुगतान का लिंक: ${payUrl(b.payToken!)}`;

type Report = (kind: "ok" | "bad", text: string) => void;

/** On a booking's card: the advance asked for, the link to send, and each UTR to check. */
export function AdvancePanel({ booking: b, report, explain }: { booking: Booking; report: Report; explain: (e: unknown) => string }) {
  const [copied, setCopied] = useState(false);
  const left = advanceLeft(b);
  const payments = b.payments ?? [];
  // An online hold has a private page before any advance is asked for: nothing to show here yet.
  if (!b.advanceDuePaise && !payments.length) return null;
  const waiting = payments.some((p) => p.status === "pending");
  const live = b.status === "tentative" || b.status === "confirmed";
  return (
    <div className="mt-3 space-y-2 rounded-md border border-line p-3" data-testid="booking-advance">
      <p className="tabular-nums">
        <strong>Advance asked:</strong> {formatINR(b.advanceDuePaise ?? 0)}
        {left > 0 ? <>, still to come {formatINR(left)}</> : <span className="font-semibold text-success">, received in full</span>}
      </p>
      {payments.length > 0 && (
        <ul className="space-y-2">
          {payments.map((p) => <Payment key={p.id} payment={p} booking={b} report={report} explain={explain} />)}
        </ul>
      )}
      {live && left > 0 && !waiting && b.payToken && (
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-primary min-h-10 px-3" target="_blank" rel="noopener noreferrer" href={whatsappLink(askMessage(b), b.mobile)}>Send link on WhatsApp</a>
          <button
            type="button"
            className="btn btn-quiet min-h-10 px-3"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(payUrl(b.payToken!));
                setCopied(true);
              } catch {
                report("bad", `Could not copy. The link is ${payUrl(b.payToken!)}`);
              }
            }}
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
          <a className="btn btn-quiet min-h-10 px-3" target="_blank" rel="noopener noreferrer" href={`/hi/booking/${b.payToken}`}>See the page</a>
        </div>
      )}
    </div>
  );
}

function Payment({ payment: p, booking: b, report, explain }: { payment: BookingPayment; booking: Booking; report: Report; explain: (e: unknown) => string }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      report("ok", done);
    } catch (e) {
      report("bad", explain(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="space-y-2" data-testid="booking-payment">
      <p className="flex flex-wrap items-center gap-2 tabular-nums">
        <span className={`rounded border px-2 text-[0.85rem] font-semibold ${PAY_STYLE[p.status]}`}>{PAY_LABEL[p.status]}</span>
        <span>{formatINR(p.amountPaise)}, UTR <strong>{p.paymentRef}</strong></span>
        <span className="text-[0.9rem] text-ink-soft">
          sent {new Date(p.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
          {p.decidedBy && `, checked by ${p.decidedBy}`}{p.rejectReason && `, reason: ${p.rejectReason}`}
        </span>
      </p>
      {p.status === "pending" && (
        <div className="flex flex-wrap items-end gap-2">
          <button
            type="button"
            className="btn btn-primary min-h-10 px-3"
            disabled={busy}
            data-action="verify-payment"
            onClick={() => {
              if (!confirm(`Is ${formatINR(p.amountPaise)} with UTR ${p.paymentRef} in the bank statement? This adds it to ${b.name}'s advance and confirms the booking.`)) return;
              void run(
                () => getRepos().bookings.verifyPayment(p.id, ""),
                `${formatINR(p.amountPaise)} added to ${b.name}'s advance.${b.status === "confirmed" ? "" : " The booking is confirmed once the whole advance is in; if it still says tentative below, its slot has gone to another booking."}`,
              );
            }}
          >
            Money received
          </button>
          {rejecting ? (
            <>
              <input className="field w-auto flex-1" placeholder="Reason (office only)" aria-label="Reason the payment was not accepted" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button
                type="button"
                className="btn btn-outline min-h-10 px-3 text-error"
                disabled={busy}
                onClick={() => {
                  if (reason.trim().length < 5) return report("bad", "Give a reason (at least 5 characters).");
                  void run(() => getRepos().bookings.rejectPayment(p.id, "", reason.trim()), `UTR ${p.paymentRef} marked as not found. ${b.name}'s page now asks for the correct UTR.`);
                }}
              >
                Mark not found
              </button>
              <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={() => setRejecting(false)}>Cancel</button>
            </>
          ) : (
            <button type="button" className="btn btn-quiet min-h-10 px-3 text-error" onClick={() => setRejecting(true)}>Not in bank…</button>
          )}
        </div>
      )}
    </li>
  );
}

const rupees = (paise: number | null | undefined) => (paise == null ? "" : String(paise / 100));
const wholePaise = (v: string) => (/^\d{1,8}$/.test(v.trim()) ? Number(v) * 100 : null);

/** Agreed rent and the advance to ask for, filled in from the usual rates when they are set. */
export function AskAdvanceForm({ booking: b, rates, trust, explain, onDone }: {
  booking: Booking;
  rates: BookingRates;
  trust: TrustSettings;
  explain: (e: unknown) => string;
  onDone: (text: string) => void;
}) {
  const startRent = b.amountPaise ?? usualRent(b, rates);
  const [rent, setRent] = useState(rupees(startRent));
  const [due, setDue] = useState(rupees(b.advanceDuePaise ?? usualAdvance(startRent, rates)));
  // Once the office types an advance, changing the rent no longer overwrites it.
  const [typed, setTyped] = useState(b.advanceDuePaise != null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const noUpi = !(trust.upiId ?? "").trim();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = wholePaise(rent);
    const advance = wholePaise(due);
    if (!amount) return setProblem("Enter the agreed rent in whole rupees.");
    if (!advance) return setProblem("Enter the advance in whole rupees.");
    if (advance > amount) return setProblem("The advance cannot be more than the rent.");
    setProblem(null);
    setBusy(true);
    try {
      const saved = await getRepos().bookings.askAdvance(b.id, amount, advance);
      onDone(`Payment link ready for ${b.name}: send it from the booking below. ${b.status === "enquiry" ? `The booking is now ${saved.status}.` : ""}`);
    } catch (err) {
      setProblem(explain(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2" data-testid="ask-advance">
      <p className="text-ink-soft sm:col-span-2">
        This makes a private page for {b.name} with the UPI QR and the amount. They have {rates.payHoldHours} hours to pay, and the date is kept for them until then. They enter the UTR there, and you check it in the bank statement.
      </p>
      {noUpi && (
        <p role="alert" className="rounded-md border border-error bg-error-tint p-3 font-semibold text-error sm:col-span-2">
          There is no trust UPI ID yet, so nobody can pay online. Add it in <Link href="/admin/settings" className="text-error">Settings</Link> first.
        </p>
      )}
      {problem && <p role="alert" className="field-error sm:col-span-2">{problem}</p>}
      <Field label="Agreed rent (₹)" required>
        {(p) => (
          <input
            {...p}
            inputMode="numeric"
            className="field"
            value={rent}
            onChange={(e) => {
              setRent(e.target.value);
              if (!typed) setDue(rupees(usualAdvance(wholePaise(e.target.value), rates)));
            }}
          />
        )}
      </Field>
      <Field label="Total advance (₹)" hint={b.advancePaise ? `${formatINR(b.advancePaise)} already received is taken off.` : undefined} required>
        {(p) => <input {...p} inputMode="numeric" className="field" value={due} onChange={(e) => { setTyped(true); setDue(e.target.value); }} />}
      </Field>
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={busy || noUpi}>Make payment link</button>
      </div>
    </form>
  );
}
