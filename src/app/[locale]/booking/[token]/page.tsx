import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AdvanceForm } from "@/components/booking/AdvanceForm";
import { PageHeader } from "@/components/site/PageHeader";
import { SuccessCheck } from "@/components/ui/SuccessCheck";
import { Link } from "@/i18n/navigation";
import { advanceLeft } from "@/lib/advance";
import { addDays, todayKeyIST } from "@/lib/calendar";
import { officePhone, spacedMobile } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import { ROOMS_EVENT } from "@/lib/events";
import { formatDay, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { formatINR } from "@/lib/money";

export async function generateMetadata({ params }: PageProps<"/[locale]/booking/[token]">) {
  const { locale, token } = await params;
  return pageMetadata(locale, "booking", `/booking/${token}`);
}

/**
 * A customer's booking, by the private link the office sends them: what was
 * agreed, the advance to pay by UPI, and where their payment stands. Never
 * cached (the state changes as the office works) and never indexed.
 */
export default async function BookingPage({ params }: PageProps<"/[locale]/booking/[token]">) {
  await connection();
  const { locale, token } = await params;
  const loc = locale as AppLocale;
  const t = await getTranslations("Booking");
  const tc = await getTranslations("Calendar");
  const repos = getServerRepos();
  const [b, trust] = await Promise.all([repos.bookings.payView(token), repos.trust.get()]);
  if (!b) notFound();

  const rooms = b.eventType === ROOMS_EVENT;
  const left = advanceLeft(b);
  const phone = officePhone(trust.phone);
  const upiId = (trust.upiId ?? "").trim();
  const last = b.lastPayment;
  const open = b.status === "tentative" || b.status === "confirmed";
  // A reported payment is shown first whatever else changed: the customer must know the office has it.
  const state =
    last?.status === "pending" ? "pending"
    : !open || b.date < todayKeyIST() ? "closed"
    : left === 0 ? "received"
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
    [t("status"), t(`statuses.${b.status}`)],
    ...(b.amountPaise != null ? [[t("rent"), formatINR(b.amountPaise)] as [string, string]] : []),
    [t("advance"), formatINR(b.advanceDuePaise)],
    ...(b.advancePaise > 0 ? [[t("received"), formatINR(b.advancePaise)] as [string, string]] : []),
    ...(b.amountPaise != null ? [[t("balance"), formatINR(Math.max(0, b.amountPaise - Math.max(b.advanceDuePaise, b.advancePaise)))] as [string, string]] : []),
  ];
  const call = (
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
              <h2 className="flex items-center gap-(--space-sm) text-[1.5rem]"><SuccessCheck />{t("receivedTitle")}</h2>
              <p className="mt-(--space-sm) text-lg">{t("receivedBody", { amount: formatINR(b.advancePaise) })}</p>
              <p className="mt-(--space-xs) text-lg">{t(b.status === "confirmed" ? "confirmedNote" : "awaitNote")}</p>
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
