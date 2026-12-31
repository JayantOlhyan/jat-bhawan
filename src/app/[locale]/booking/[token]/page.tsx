import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AdvanceForm } from "@/components/booking/AdvanceForm";
import { HoldCountdown } from "@/components/booking/HoldCountdown";
import { ReleaseHold } from "@/components/booking/ReleaseHold";
import { PageHeader } from "@/components/site/PageHeader";
import { SuccessCheck } from "@/components/ui/SuccessCheck";
import { Link } from "@/i18n/navigation";
import { advanceLeft } from "@/lib/advance";
import { addDays, todayKeyIST } from "@/lib/calendar";
import { officePhone, spacedMobile } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import { ROOMS_EVENT } from "@/lib/events";
import { formatDate, formatDay, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { formatINR } from "@/lib/money";

export async function generateMetadata({ params }: PageProps<"/[locale]/booking/[token]">) {
  const { locale, token } = await params;
  return pageMetadata(locale, "booking", `/booking/${token}`);
}

/**
 * A customer's booking, by their private link (given when they hold a slot, or
 * sent by the office): how long the slot is kept, what was agreed, the advance
 * to pay by UPI, and where their payment stands. Never
 * cached (the state changes as the office works) and never indexed.
 */
export default async function BookingPage({ params }: PageProps<"/[locale]/booking/[token]">) {
  await connection();
  const { locale, token } = await params;
  const loc = locale as AppLocale;
  const t = await getTranslations("Booking");
  const tc = await getTranslations("Calendar");
  const ts = await getTranslations("Slots");
  const repos = getServerRepos();
  const [b, trust] = await Promise.all([repos.bookings.payView(token), repos.trust.get()]);
  if (!b) notFound();

  const rooms = b.eventType === ROOMS_EVENT;
  const left = advanceLeft(b);
  const phone = officePhone(trust);
  const upiId = (trust.upiId ?? "").trim();
  const last = b.lastPayment;
  const open = b.status === "tentative" || b.status === "confirmed";
  // A reported payment is shown first whatever else changed: the customer must know the office has it.
  // Before the office has agreed the rent there is nothing to pay: the slot is only being kept.
  const asked = b.advanceDuePaise > 0;
  const state =
    last?.status === "pending" ? "pending"
    : !open || b.date < todayKeyIST() ? "closed"
    : b.status === "confirmed" && left === 0 ? "received"
    : asked && left === 0 ? "received"
    : !asked ? (b.held ? "held" : "expired")
    : !b.available ? "taken"
    : !upiId ? "noUpi"
    : "pay";

  const facts: Array<[string, string]> = [
    [t("for"), b.name],
    [t(rooms ? "checkIn" : "date"), formatDay(loc, b.date, { weekday: "long" })],
    ...(rooms && b.nights ? [[t("checkOut"), formatDay(loc, addDays(b.date, b.nights), { weekday: "long" })] as [string, string]] : []),
    [t("place"), rooms
      ? (b.rooms && b.nights ? t("roomsValue", { rooms: b.rooms, nights: b.nights }) : t("guestRooms"))
      : [b.hall && tc(`halls.${b.hall}`), tc(`slots.${b.slot}`)].filter(Boolean).join(", ")],
    [t("status"), b.status === "tentative" && !asked ? ts(b.held ? "statusHeld" : "statusExpired") : t(`statuses.${b.status}`)],
    ...(b.amountPaise != null ? [[t("rent"), formatINR(b.amountPaise)] as [string, string]] : []),
    ...(asked ? [[t("advance"), formatINR(b.advanceDuePaise)] as [string, string]] : []),
    ...(b.advancePaise > 0 ? [[t("received"), formatINR(b.advancePaise)] as [string, string]] : []),
    ...(b.amountPaise != null ? [[t("balance"), formatINR(Math.max(0, b.amountPaise - Math.max(b.advanceDuePaise, b.advancePaise)))] as [string, string]] : []),
  ];
  const deadline = (iso: string) => formatDate(loc, iso, { weekday: "short", month: "short", year: undefined, hour: "numeric", minute: "2-digit" });
  const call = phone && (
    <a href={`tel:+91${phone}`} className="btn btn-outline mt-(--space-md)">{t("call", { phone: spacedMobile(phone) })}</a>
  );

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="container-site grid items-start gap-(--space-xl) pb-(--space-2xl) lg:grid-cols-2">
        <dl className="ledger-rows">
          {facts.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-(--space-md) py-(--space-sm)">
              <dt className="font-semibold text-maroon">{k}</dt>
              <dd className="tabular-nums break-words">{v}</dd>
            </div>
          ))}
        </dl>

        <section className="card-raised p-(--space-md) sm:p-(--space-lg)" data-testid="booking-state" data-state={state}>
          {state === "pending" && last && (
            <>
              <h2 className="text-[1.5rem]">{t("pendingTitle")}</h2>
              <p className="mt-(--space-sm) text-lg">{t("pendingBody", { amount: formatINR(last.amountPaise), utr: last.paymentRef })}</p>
              {call}
            </>
          )}
          {state === "received" && (
            <>
              <h2 className="flex items-center gap-(--space-sm) text-[1.5rem]"><SuccessCheck />{b.advancePaise > 0 ? t("receivedTitle") : t("statuses.confirmed")}</h2>
              {b.advancePaise > 0 && <p className="mt-(--space-sm) text-lg">{t("receivedBody", { amount: formatINR(b.advancePaise) })}</p>}
              <p className="mt-(--space-xs) text-lg">{t(b.status === "confirmed" ? "confirmedNote" : "awaitNote")}</p>
            </>
          )}
          {state === "held" && b.holdUntil && (
            <>
              <h2 className="text-[1.5rem]">{ts("heldTitle")}</h2>
              <div className="mt-(--space-sm)"><HoldCountdown until={b.holdUntil} /></div>
              <p className="mt-(--space-xs) text-ink-soft">{ts("heldTill", { until: deadline(b.holdUntil) })}</p>
              <p className="mt-(--space-md) text-lg">{ts("heldBody")}</p>
              {call}
              <ReleaseHold token={token} />
            </>
          )}
          {state === "expired" && (
            <>
              <h2 className="text-[1.5rem]">{ts("expiredTitle")}</h2>
              <p className="mt-(--space-sm) text-lg">{ts(b.available ? "expiredFree" : "expiredTaken")}</p>
              <div className="flex flex-wrap gap-x-(--space-sm)">
                <Link href={rooms ? "/rooms" : "/hall"} className="btn btn-primary mt-(--space-md)">{ts("chooseAgain")}</Link>
                {call}
              </div>
            </>
          )}
          {(state === "closed" || state === "taken" || state === "noUpi") && (
            <>
              <p className="text-lg">{t(state)}</p>
              {call}
            </>
          )}
          {state === "pay" && (
            <>
              <h2 className="text-[1.5rem]">{t("payTitle")}</h2>
              <p className="mt-(--space-xs) text-lg">{t("toPay")}: <strong className="tabular-nums text-maroon">{formatINR(left)}</strong></p>
              {b.holdUntil && (b.held ? (
                <div className="mt-(--space-sm)" data-testid="pay-deadline">
                  <HoldCountdown until={b.holdUntil} />
                  <p className="text-ink-soft">{ts("payTill", { until: deadline(b.holdUntil) })}</p>
                </div>
              ) : (
                <p className="mt-(--space-sm) rounded-(--radius-card) border border-warn bg-warn-tint p-3">{ts("payLate")}</p>
              ))}
              {last?.status === "rejected" && (
                <p role="alert" className="mt-(--space-sm) rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error">{t("rejected", { utr: last.paymentRef })}</p>
              )}
              {/* Said before the QR, not after: the money does not come back. */}
              <p className="my-(--space-md) rounded-(--radius-card) border border-warn bg-warn-tint p-3">
                {t("noRefund")} <Link href="/refund" className="font-semibold">{t("refundLink")}</Link>
              </p>
              <AdvanceForm token={token} amountPaise={left} upiId={upiId} payee={trust.nameEn} />
            </>
          )}
        </section>
      </div>
    </>
  );
}
