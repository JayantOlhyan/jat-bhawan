# Governance, measurement and handover

Prepared 29 November 2026 · v1.0. Owner: Jayant prepares; committee owns account, facts, credentials and release. Named office lead, backup and approver remain unassigned. Approval: pending.

## Ownership and access

Account email, recovery phone and primary business ownership must belong to the committee. Grant named collaborators only the permissions needed; remove access on departure. Do not put passwords, recovery codes or donor/customer details in this repository. Enable 2FA, verify both primary and backup admins can access the account, and store backup codes in the committee's password manager. Meta recommends 2FA in its [business protection guidance](https://te-in.facebook.com/business/protecting-businesses). No account security state was inspected or changed here.

## Measurement

Baseline unknown: reach, saves, shares, profile visits, link clicks, enquiry count, qualified enquiries and confirmed bookings must be collected from the actual account and office. Record unavailable values as blank, never zero. Meta's [Insights course](https://en-gb.facebook.com/business/learn/lessons/instagram-insights-course) supports account/content measurement; specific live menu behavior has not been verified.

`reporting.csv` is a CSV reporting sheet with weekly/monthly fields and baseline state. Define qualified hall lead as a consenting enquirer who supplied event date, time, estimated guests and event type. Conversion rate = confirmed hall bookings / qualified hall leads from the same enquiry cohort. Save rate = saves / reached accounts; share rate = shares / reached accounts. Do not divide by zero or count an unresolved enquiry as a booking. Separate donations from booking revenue and social engagement.

Proposed first 30-day targets: all posts fact-checked and approved; at least 90% of enquiries acknowledged within one office working day; no rights/privacy incidents; capture a baseline before setting reach or lead targets. Compare useful enquiries per post rather than promising a follower count. Weekly 20-minute review: content outcomes, unresolved enquiries, errors and next experiment. Monthly report: baseline versus current, qualified lead cohort, actual bookings, best questions, experiment limitations, decisions and next month.

Tracking: existing site sends `hall_enquiry` after an accepted enquiry and `donation_complete` on a verified donation view (`src/components/hall/HallBooking.tsx`, `src/components/donate/SuccessView.tsx`). Analytics IDs are environment controlled. Code presence does not establish a configured account or reliable attribution; repeat views may need deduplication review before relying on donation totals. Never infer revenue from event count alone. UTM parameters identify the source session but are not persisted into enquiry records by this pack. For source attribution, ask the enquirer or obtain explicit consent for a minimal source note; do not claim end-to-end attribution exists.

## Live acceptance tests (not executed)

| Test | Expected evidence | Owner |
|---|---|---|
| Profile link from second phone | HTTPS correct domain, Hindi hall page, intact UTMs, no demo facts | Jayant + committee |
| Contact and visit buttons | Correct committee number/email/map pin, expected app opens | Committee |
| Hall enquiry | Form acceptance, office sees same enquiry, no duplicate after refresh, response received | Jayant + office |
| Analytics | Consent behavior as agreed; one test hall event in GA4 DebugView; no phone/name in payload | Jayant |
| Booking conversion | Office marks correct booking; de-identified lead ID joins to approved enquiry source | Office |
| Donations if promoted | Authorized gateway/UPI, test/sandbox payment, verify, receipt, no public private data | Jayant + committee |
| Account security/recovery | Primary/backup named admins, 2FA and recovery ownership confirmed privately | Committee |
| Creative preview | Hindi font intact, profile crop, Reel safe areas, mobile legibility, links correct | Jayant |

No production payment or live account action is performed as part of asset preparation. Live tests require the actual account/domain and verified details.

## Consent and rights

`asset-rights.csv` inventories each actual photograph used in the pack; provenance is repository supplied, permission remains unverified. Existing AI-assisted façade/Street View art is excluded from this social pack. Do not use people in `elders.webp`, member portraits or identifiable visitors without documented permission. Never invent quotes, bookings, fundraising totals or customer engagement. A testimonial requires exact wording, attributable name only with permission, context/date, approved channels and withdrawal contact. No testimonials supplied: the feedback template is an invitation, not an endorsement.

Private lead records belong in the committee's restricted system, not the public repo. `lead-register.csv` contains only headings. Restrict access, record contact permission and purpose, and review retention monthly; proposed deletion/anonymization after 90 days for closed unconverted enquiries, subject to committee policy and applicable review. Keep financial/booking records only under the relevant approved retention policy. This is an operating proposal, not a legal compliance certification.

## Folder structure and usage

`design/instagram/logos/`: self-contained outlined SVG outputs. `logos/source/`: editable text-source SVGs; install bundled fonts before editing. `fonts/`: downloaded original fonts plus OFL licences. `highlights/`: original geometric SVG covers. `templates/`: editable HTML/CSS compositions. `exports/`: PNGs including logos/profile/highlights/templates. `asset-manifest.json`: dimensions, alt text and approval state. `tools/`: local outline/export utilities. `docs/brand-instagram/`: strategy, checklist, CSVs and test evidence.

Naming: `JB_channel_topic_YYYYMMDD_v01_language` for approved production derivatives; keep approval records alongside restricted production files. Do not overwrite approved revisions; retain source and export together. The existing website implementation remains the identity source for tokens and has not been redesigned.

Editable source does not imply a Canva/Figma file or an installed video editor preset. This handover provides SVG/HTML/CSS and a documented video preset; a native editor project, filmed sample reel and live asset upload remain pending.

## Release gates and monthly maintenance

1. Committee approves verified discovery and proposed positioning; legal/public details resolved.
2. Jayant and committee approve logo, visual board and voice; record exact version.
3. Actual account profile, highlights, three pinned posts and sample creative previewed and approved; sample reel filmed/edited if used.
4. Live lead flow, analytics, account security and asset handover tested; all rights cleared.
5. Named committee approver authorizes launch and agrees the next review date. A proposed monthly review cadence exists; no reminder or scheduled automation has been created.

Monthly refresh owner: committee office lead for facts, Jayant for artwork. Review bio, link/contact buttons, hours, pinned posts, highlight story dates, comments, access list, rights and unanswered enquiries. Replace stale price/availability copy immediately. Pause affected scheduled content after an incident until facts are verified.

## Change log

2026-11-29 v1.0: existing site identity extended to a logo/social pack; full checklist mapped; copy, calendar, rights and reporting registers prepared. No committee sign-off or live-account test recorded.

Sign-off remains open: committee approver, Jayant reviewer, approved version/date and next review date. Do not fill these fields on anyone's behalf.
