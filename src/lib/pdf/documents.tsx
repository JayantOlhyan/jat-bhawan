import "server-only";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import QRCode from "qrcode";
import type { Booking, Donation, Fund, Member, Resource, TrustSettings } from "../data/types";
import { amountInWordsEn, amountInWordsHi, formatINR } from "../money";
import { FONT, registerFonts } from "./fonts";

const MAROON = "#7a1f2b";
const BRASS = "#a8823a";
const INK = "#2a2420";
const SOFT = "#6b5f55";

const s = StyleSheet.create({
  page: { fontFamily: FONT as unknown as string, fontSize: 10.5, color: INK, padding: 32 },
  h1: { fontSize: 18, fontWeight: 700, color: MAROON, textAlign: "center" },
  sub: { fontSize: 10, color: SOFT, textAlign: "center", marginTop: 2 },
  rule: { borderBottomWidth: 1.2, borderBottomColor: BRASS, marginVertical: 10 },
  row: { flexDirection: "row", paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: "#e6dccb" },
  label: { width: "38%", color: SOFT },
  value: { width: "62%", fontWeight: 700 },
  small: { fontSize: 8.5, color: SOFT },
});

const fmtDate = (iso: string, locale: "en-IN" | "hi-IN" = "en-IN") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(new Date(iso));

async function qr(url: string): Promise<string> {
  return QRCode.toDataURL(url, { margin: 0, width: 240, color: { dark: INK, light: "#ffffff" } });
}

function Header({ trust }: { trust: TrustSettings }) {
  return (
    <View>
      <Text style={s.h1}>{trust.nameHi}</Text>
      <Text style={[s.h1, { fontSize: 13 }]}>{trust.nameEn}</Text>
      <Text style={s.sub}>{trust.addressEn}</Text>
      <Text style={s.sub}>Reg. No. {trust.regNo}{trust.phone ? ` · ${trust.phone}` : ""}{trust.email ? ` · ${trust.email}` : ""}</Text>
      <View style={s.rule} />
    </View>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <View style={s.row}><Text style={s.label}>{label}</Text><Text style={s.value}>{value}</Text></View>
);

// ───────── Donation receipt (A5) ─────────

export async function ReceiptPdf({ d, fund, trust, verifyUrl }: { d: Donation; fund?: Fund; trust: TrustSettings; verifyUrl?: string }) {
  registerFonts();
  const code = verifyUrl ? await qr(verifyUrl) : null;
  const mode = { online: "Online", cash: "Cash", cheque: "Cheque", upi_manual: "UPI", legacy: "Earlier record" }[d.source];
  return (
    <Document title={`Receipt ${d.receiptNo ?? ""}`} author={trust.nameEn}>
      <Page size="A5" style={s.page}>
        <Header trust={trust} />
        <Text style={[s.h1, { fontSize: 14, marginBottom: 8 }]}>दान रसीद · Donation Receipt</Text>
        <Row label="Receipt No. / रसीद क्रमांक" value={d.receiptNo ?? "—"} />
        <Row label="Date / दिनांक" value={fmtDate(d.verifiedAt ?? d.donatedAt)} />
        <Row label="Received from / दाता" value={d.display === "anonymous" && !d.donorName ? "गुप्त दान / Anonymous" : d.donorName} />
        {d.donorFatherName ? <Row label="S/o, W/o / पिता/पति" value={d.donorFatherName} /> : null}
        {d.donorVillage ? <Row label="Village / गाँव" value={d.donorVillage} /> : null}
        <Row label="Amount / राशि" value={formatINR(d.amountPaise)} />
        <Row label="In words" value={amountInWordsEn(d.amountPaise)} />
        <Row label="शब्दों में" value={amountInWordsHi(d.amountPaise)} />
        <Row label="Fund / कोष" value={fund ? `${fund.nameHi} / ${fund.nameEn}` : "—"} />
        <Row label="Mode / माध्यम" value={`${mode}${d.paymentRef ? ` · ${d.paymentRef}` : ""}`} />
        {trust.has80g && trust.reg80gNo ? (
          <View style={{ marginTop: 8, padding: 6, borderWidth: 0.6, borderColor: BRASS }}>
            <Text style={s.small}>
              Donations to {trust.nameEn} qualify for deduction under section 80G of the Income-tax Act (old tax regime). 80G Reg. No. {trust.reg80gNo}
              {trust.reg80gValidTill ? `, valid till ${fmtDate(trust.reg80gValidTill)}` : ""}. Trust PAN: {trust.pan ?? "—"}.
            </Text>
          </View>
        ) : null}
        {d.status === "void" ? <Text style={{ marginTop: 10, color: "#b00020", fontWeight: 700, textAlign: "center" }}>VOID — {d.voidReason}</Text> : null}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 18 }}>
          {code ? <View><Image src={code} style={{ width: 62, height: 62 }} /><Text style={s.small}>Scan to verify</Text></View> : <View />}
          <View style={{ alignItems: "center" }}>
            <Text style={{ borderTopWidth: 0.6, borderTopColor: INK, paddingTop: 3, width: 140, textAlign: "center" }}>Authorised signatory</Text>
            <Text style={s.small}>अधिकृत हस्ताक्षरकर्ता</Text>
          </View>
        </View>
        <Text style={[s.small, { marginTop: 14, textAlign: "center" }]}>Computer-generated receipt. धन्यवाद · Thank you for your support.</Text>
      </Page>
    </Document>
  );
}

// ───────── सम्मान पत्र (A4 landscape) ─────────

export async function CertificatePdf({ d, trust, verifyUrl }: { d: Donation; trust: TrustSettings; verifyUrl: string }) {
  registerFonts();
  const code = await qr(verifyUrl);
  const name = d.display === "anonymous" ? "गुप्त दानदाता" : d.donorName;
  return (
    <Document title={`सम्मान पत्र ${d.receiptNo ?? ""}`} author={trust.nameEn}>
      <Page size="A4" orientation="landscape" style={[s.page, { padding: 28 }]}>
        <View style={{ flex: 1, borderWidth: 3, borderColor: BRASS, padding: 6 }}>
          <View style={{ flex: 1, borderWidth: 1, borderColor: MAROON, padding: 30, alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ alignItems: "center" }}>
              <Text style={{ fontSize: 16, color: SOFT }}>{trust.nameHi}</Text>
              <Text style={{ fontSize: 40, fontWeight: 700, color: MAROON, marginTop: 8 }}>सम्मान पत्र</Text>
              <Text style={{ fontSize: 14, color: SOFT }}>Certificate of Appreciation</Text>
            </View>
            <View style={{ alignItems: "center", maxWidth: 560 }}>
              <Text style={{ fontSize: 14 }}>यह सम्मान पत्र सादर प्रदान किया जाता है</Text>
              <Text style={{ fontSize: 30, fontWeight: 700, marginVertical: 10, color: INK }}>{name}</Text>
              {d.display !== "anonymous" && (d.donorFatherName || d.donorVillage) ? (
                <Text style={{ fontSize: 13, color: SOFT }}>{[d.donorFatherName && `सुपुत्र/पत्नी ${d.donorFatherName}`, d.donorVillage].filter(Boolean).join(", ")}</Text>
              ) : null}
              <Text style={{ fontSize: 14, marginTop: 12, textAlign: "center", lineHeight: 1.5 }}>
                {`जाट भवन, नजफगढ़ के लिए आपके उदार सहयोग${d.display === "hide_amount" ? "" : ` (${formatINR(d.amountPaise)})`} हेतु ट्रस्ट आपका हार्दिक आभार व्यक्त करता है।`}
              </Text>
              <Text style={{ fontSize: 12, marginTop: 6, color: SOFT, textAlign: "center" }}>
                With heartfelt thanks for your generous contribution to Jat Bhawan, Najafgarh.
              </Text>
            </View>
            <View style={{ flexDirection: "row", width: "100%", justifyContent: "space-between", alignItems: "flex-end" }}>
              <View><Image src={code} style={{ width: 70, height: 70 }} /><Text style={s.small}>{d.receiptNo} · {fmtDate(d.verifiedAt ?? d.donatedAt, "hi-IN")}</Text></View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ borderTopWidth: 0.8, borderTopColor: INK, paddingTop: 4, width: 180, textAlign: "center" }}>अध्यक्ष / President</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={{ borderTopWidth: 0.8, borderTopColor: INK, paddingTop: 4, width: 180, textAlign: "center" }}>मंत्री / Secretary</Text>
              </View>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

// ───────── Member card (ID-1 size, front and back) ─────────

const CARD: [number, number] = [243, 153]; // 85.6 × 54 mm in points

export async function MemberCardPdf({ m, trust, verifyUrl, photo }: { m: Member; trust: TrustSettings; verifyUrl: string; photo?: Buffer | null }) {
  registerFonts();
  const code = await qr(verifyUrl);
  const type = { life: "आजीवन सदस्य · Life member", general: "साधारण सदस्य · Member", founder: "संस्थापक सदस्य · Founder", honorary: "मानद सदस्य · Honorary" }[m.memberType];
  return (
    <Document title={`Member card ${m.memberNo ?? ""}`} author={trust.nameEn}>
      <Page size={CARD} style={[s.page, { padding: 0, fontSize: 7.5 }]}>
        <View style={{ backgroundColor: MAROON, paddingVertical: 5, paddingHorizontal: 8 }}>
          <Text style={{ color: "#fff", fontSize: 10, fontWeight: 700 }}>{trust.nameHi}</Text>
          <Text style={{ color: "#f1e6cf", fontSize: 7 }}>{trust.nameEn} · सदस्यता कार्ड</Text>
        </View>
        <View style={{ flexDirection: "row", padding: 8, gap: 8 }}>
          {photo ? <Image src={photo} style={{ width: 52, height: 64, objectFit: "cover", borderWidth: 0.6, borderColor: BRASS }} />
            : <View style={{ width: 52, height: 64, backgroundColor: "#efe6d6" }} />}
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, fontWeight: 700 }}>{m.nameHi ?? m.name}</Text>
            {m.nameHi ? <Text style={{ fontSize: 8 }}>{m.name}</Text> : null}
            <Text style={{ color: SOFT, marginTop: 2 }}>{m.fatherName ? `S/o / W/o ${m.fatherName}` : ""}</Text>
            <Text style={{ color: SOFT }}>{[m.gotra, m.village].filter(Boolean).join(" · ")}</Text>
            <Text style={{ marginTop: 3, fontWeight: 700, color: MAROON }}>{type}</Text>
            <Text style={{ marginTop: 2 }}>No. {m.memberNo ?? "—"}{m.validTill ? ` · Valid till ${fmtDate(m.validTill)}` : ""}</Text>
          </View>
        </View>
      </Page>
      <Page size={CARD} style={[s.page, { padding: 10, fontSize: 7 }]}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <Image src={code} style={{ width: 70, height: 70 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: 700 }}>सत्यापन / Verify</Text>
            <Text style={{ color: SOFT }}>Scan the code or open the verify page and enter {m.cardCode}.</Text>
            <Text style={{ marginTop: 6, color: SOFT }}>{trust.addressEn}</Text>
            <Text style={{ color: SOFT }}>{trust.phone}</Text>
          </View>
        </View>
        <Text style={{ marginTop: 8, color: SOFT }}>If found, please return to the Bhawan office. यह कार्ड मिलने पर कृपया भवन कार्यालय में लौटाएँ।</Text>
      </Page>
    </Document>
  );
}

// ───────── Booking confirmation (A5) ─────────

export async function BookingPdf({ b, resource, trust }: { b: Booking; resource?: Resource; trust: TrustSettings }) {
  registerFonts();
  const slot = { full: "Full day / पूरा दिन", morning: "Morning / सुबह", evening: "Evening / शाम", night: "Night stay / रात्रि" }[b.slot];
  const status = { confirmed: "CONFIRMED / पक्की", tentative: "TENTATIVE / अस्थायी", enquiry: "REQUEST / अनुरोध", hold: "ON HOLD", cancelled: "CANCELLED / रद्द", rejected: "NOT AVAILABLE", expired: "EXPIRED" }[b.status];
  const balance = Math.max(0, (b.totalPaise ?? 0) - (b.advancePaise ?? 0));
  return (
    <Document title={`Booking ${b.bookingNo ?? ""}`} author={trust.nameEn}>
      <Page size="A5" style={s.page}>
        <Header trust={trust} />
        <Text style={[s.h1, { fontSize: 14, marginBottom: 4 }]}>बुकिंग पुष्टि · Booking Confirmation</Text>
        <Text style={{ textAlign: "center", fontWeight: 700, color: b.status === "confirmed" ? "#1f6b3a" : MAROON, marginBottom: 8 }}>{status}</Text>
        <Row label="Booking No. / क्रमांक" value={b.bookingNo ?? "—"} />
        <Row label="Hall / Room" value={resource ? `${resource.nameHi} / ${resource.nameEn}${(b.units ?? 1) > 1 ? ` × ${b.units}` : ""}` : "—"} />
        <Row label="Date / तारीख" value={b.dateTo && b.dateTo !== b.date ? `${fmtDate(b.date)} – ${fmtDate(b.dateTo)} (nights)` : fmtDate(b.date)} />
        <Row label="Slot / समय" value={slot} />
        <Row label="Booked by / नाम" value={b.name} />
        <Row label="Mobile" value={b.mobile} />
        {b.eventType ? <Row label="Event / कार्यक्रम" value={b.eventType} /> : null}
        {b.totalPaise ? <Row label="Total / कुल" value={formatINR(b.totalPaise)} /> : null}
        {b.advancePaise ? <Row label="Advance / अग्रिम" value={formatINR(b.advancePaise)} /> : null}
        {b.totalPaise ? <Row label="Balance due / शेष" value={formatINR(balance)} /> : null}
        {b.adminNote ? <Row label="Office note" value={b.adminNote} /> : null}
        {resource?.rulesEn || resource?.rulesHi ? (
          <View style={{ marginTop: 8 }}><Text style={{ fontWeight: 700 }}>Rules / नियम</Text><Text style={s.small}>{resource.rulesHi ?? ""}{"\n"}{resource.rulesEn ?? ""}</Text></View>
        ) : null}
        <Text style={[s.small, { marginTop: 14, textAlign: "center" }]}>Please bring this confirmation on the day. See the refund & cancellation policy on the website.</Text>
      </Page>
    </Document>
  );
}
