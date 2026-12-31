# Content the committee needs to send

What the site still needs from the Trust, and what is done (updated 27 Dec 2026). Each row says what to send and which file it replaces.

## Images

Every image slot on the public site. Photos go into `public/demo/` and are picked up automatically: a real `<slot>.jpg` (or `.jpeg .png .webp .avif`) always wins over a `<slot>.sample.webp`. The pages need no code change, only a rebuild/redeploy. The five `.sample.webp` files are now photoreal AI samples (no people); the entrance sample is derived from the real exterior but its signage and dressing are generated.

| File | Where it shows | Current state |
|---|---|---|
| `public/demo/story.webp` (real photo, 23 Nov 2026: the building front) | Home "idea" section (4:3 crop) and About column (3:4 crop) | **Done: real photo.** Copy of `public/photos/building-front-2.webp`; crop set by `STORY_FOCUS` in `src/lib/brand.ts`. |
| `public/demo/hall.webp` (real photo: the main hall) | Hall page main photo | **Done: real photo.** Copy of `public/photos/hall-wide.webp`. |
| `public/photos/*.webp` (36 real photos, 23 Nov 2026, web-sized, location data stripped) | Hall page "A look inside" (6) and the Photos page `/gallery` (all 36, by section); the hero arch and share image use `hero-front.webp` | **Done.** Listed in `src/lib/photos.ts`; captions in `Gallery.photos.*` (both languages). Originals stay outside the repo. |
| `public/brand/hero-building.webp` (transparent cut-out of the façade) | Home hero only (the main entry image); the share image and the rest of the site use the real photos | **Kept by request as the entry image.** AI-assisted cut-out based on a Google Street View screenshot. Picked up at build time (`next.config.ts`); without it the hero shows the real front photo in the brass arch. |
| `public/brand/hall-icon.webp` | Home "hall" card, beside the heading | Decorative miniature of the Bhawan, based on the same exterior. Keep (update if the façade photo shows different details). |
| `public/brand/scenes/{donors,hall,committee,members,about,contact}.webp` | Right of the page title on those pages (≥ 768 px only) | Decorative brand illustration. Keep. |
| `public/brand/scenes/not-found.webp` | 404 page, above the title | Decorative brand illustration. Keep. |
| `public/brand/og.png` | Share preview (WhatsApp, Facebook, X) for every public page | Built from the site's own fonts and art, with the real front photo (`public/photos/hero-front.webp`) in the arch, whatever the hero shows. Regenerate with `npm run og` if that photo changes. |
| `public/brand/hero-*.webp`, `icons/`, `tiers/` | Hero, icons, tier medals (also on honour certificates) | Decorative brand art. Keep. |
| Committee member photos (square, head and shoulders) | Admin → Committee → Edit | A neutral portrait figure shows where each photo goes. |
| Member photos (optional, with consent) | Admin → Members → Edit | Initials avatars until then. |

When a sample is replaced, delete the `.sample.webp` file too (the real photo wins anyway, but it keeps the folder honest).

## Trust details → `src/lib/data/seed/static.ts` (`SEED_TRUST`), later the `trust_settings` table
- Registered trust name (Hindi + English). Placeholder: "जाट भवन ट्रस्ट, नजफगढ़ / Jat Bhawan Trust, Najafgarh"
- Registration number. Placeholder: `REG/XXXX/XXXX (placeholder)`
- ~~Full postal address~~ **Done:** Jharoda Road, near Anaj Mandi, Najafgarh, New Delhi 110043.
- ~~Office phone, WhatsApp and email~~ **Done:** the Treasurer's and the Media In-Charge's numbers and the Trust's Gmail (`src/lib/contacts.ts`). Admin → Settings overrides them.
- 80G status: does the trust have a valid 80G certificate? (`has80g`, currently `false`). If yes: the certificate number and validity for the receipt text (`Receipt.eightyG` in `messages/*.json`). The PAN field on the donate form appears only when this is `true`.
- Receipt prefix (currently `JBN`) and the starting receipt number for FY 2026-27 if paper receipts were already issued.
- Authorised signatory name/designation and a scanned signature (receipt).
- Honour certificate (सम्मान पत्र) wording: a draft is in `messages/*.json` (`Certificate`), editable in Admin → Website text → Honour certificate. The committee should approve it before certificates are handed out.
- Office hours: the site says 9 am to 5 pm. Please confirm (`Contact.hoursValue`).
- Google Maps link / plus code for the exact location (paste it in Admin → Settings).

## Funds and tiers → `src/lib/data/seed/static.ts`, later the `funds` / `tiers` tables
- Confirm the fund names (Hindi + English): सामान्य कोष, भवन रखरखाव कोष, शिक्षा सहायता कोष are placeholders.
- Confirm the tier names and thresholds: संरक्षक ₹1,00,000+, महादानी ₹51,000+, दानवीर ₹21,000+, सहयोगी ₹11,000+, दानदाता below.

## Registers (sample data today)
| Item | Replaces | Format we need |
|---|---|---|
| Donor register (all past donations) | `src/lib/data/seed/donations.ts` (120 sample rows) | Excel/CSV: date, receipt no., name, father's/husband's name, village, gotra, mobile, amount, fund, mode, display choice (name+amount / hide amount / anonymous) |
| Member list | `src/lib/data/seed/people.ts` → `SEED_MEMBERS` (40 sample) | name (Hindi + English), father's name, gotra, village, member type, phone, **written consent to show phone (yes/no)**, consent to be listed |
| Current committee | **Done:** the names from the committee board (Admin → Committee) | photos, and consent to show each phone |
| Past committees | `Committee.pastBody` placeholder | year range + list of office bearers |
| Existing hall bookings | `SEED_BOOKINGS` (15 sample + 6 enquiries) | date, slot, name, mobile, event, status |

## Text marked `[placeholder]` / `[प्लेसहोल्डर]` in `messages/hi.json` and `messages/en.json`
- ~~`Home.historyBody`~~ **Done (9 Dec 2026):** foundation stone 5 June 2014, inauguration 13 December 2026, built only from the Samaj's donations, no government help.
- `About.*`: **lead and aims done** (nation first, Samaj priority, free hall for Samaj meetings, nation-building/student education, Army personnel). Still needed: `About.trustBody` (who runs the Bhawan and how the committee is chosen).
- ~~`Hall.*`~~ **Done:** two halls of 400 (ground floor + basement), 24 AC rooms (double bed, attached western bathroom, geyser), rules (+ no arms/ammunition, no firecrackers). Rent for halls and rooms is deliberately not shown: the page has enquiry buttons instead (rooms ≈ ₹1,100–1,500, office only). Not confirmed, so left out of Facilities: kitchen, dining area, parking, power backup.
- `Privacy.*`: needs the grievance officer's name/phone/email and a review by the trust (DPDP Act 2023).
- `Terms.*`, `Refund.*`: confirm the refund window and hall cancellation rules.
- `Receipt.eightyG`: only if 80G applies.

## Other decisions needed
- Payment gateway account (KYC in the trust's name) and settlement bank account, for the real online payments.
- The trust's UPI ID (Admin → Settings). Until it is set, donations and booking advances can't be paid online; the booking page asks the customer to call the office instead.
- How long a slot is held: 24 hours for an online request, 48 hours to pay the advance (Admin → Settings). Change them there, or set the first to 0 to stop online holds.
- Donations above ₹1,00,000 go to the Treasurer on WhatsApp. The Treasurer should agree to receive these messages.
- Hall and room rates and the usual advance % (Admin → Settings → Hall and room rates). Optional and office-only: without them the office types the rent and advance for each booking.
- ~~Domain name~~ **Done:** jat-samaj-najafgarh.in.
