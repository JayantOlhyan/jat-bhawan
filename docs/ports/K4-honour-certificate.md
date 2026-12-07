# Port plan K4: honour certificate PDF (सम्मान पत्र)

Source: `origin/backend/supabase`:
- `CertificatePdf` in `src/lib/pdf/documents.tsx` (`@react-pdf/renderer`, A4 landscape, QR to `/verify/<code>`);
- `/api/pdf/certificate/[id]`;
- `donations.certificate_code` (6 random bytes, set in `verify_donation`).

## How main differs
- Main prints PDFs with headless Chromium (`/api/receipts/[id]/pdf`, `@sparticuz/chromium`) from a normal page. One PDF stack is enough, so **don't add `@react-pdf/renderer`**.
- Main has no `certificate_code`.

## Plan (after launch, once the wording is supplied)
1. **Migration, additive:**
   - `donations.certificate_code text unique` (12 hex characters from `gen_random_bytes(6)`);
   - `verify_donation()` sets it when a donation is verified at or above a configurable minimum (`trust_settings.certificate_min_paise`, null = no certificates);
   - backfill existing verified donations at or above that amount (`where status = 'verified' and amount_paise >= …`).
2. **Page `/[locale]/certificate/[code]`:**
   - A4 landscape, print CSS, `noindex`, 404 for an unknown code;
   - QR to `/verify/<code>` (K5), drawn as an SVG on the server; add `qrcode` only if no existing helper fits;
   - **PDF:** `/api/certificates/[code]/pdf`, the same Chromium route as receipts, with A4 landscape.
3. **Admin:** a "Certificate" button on verified donations that have a code; optionally send it with the e-receipt (WhatsApp document) once the office wants that.
4. **Client data needed, never invented:**
   - the **certificate wording** in Hindi and English (the old line's text is a draft, not approved);
   - which donations qualify (minimum amount or tiers);
   - the signatory's name and title, and any seal or signature image.
   - Until supplied, `certificate_min_paise` stays null: no codes, no button, no page.
5. **Tests:**
   - unit: code format, and the threshold logic in SQL;
   - e2e: verify a qualifying donation → the certificate page renders in hi and en → the PDF route returns `application/pdf` → `/verify/<code>` says valid;
   - e2e: a voided donation's certificate shows as void.

## Size and risk
About 400 lines plus one migration. Low risk, but **blocked on the wording**.
