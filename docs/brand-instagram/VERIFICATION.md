# Verification — 29 November 2026

## Artwork render checks

Rendered all 13 HTML canvases in local headless Chromium via `node design/instagram/tools/export.mjs`. Font load checks for Mukta/Tiro pass, no body/footer overlap, and no vertical canvas overflow after correction of two crowded photo posters. Story/Reel headline, body and CTA bounds also pass the documented x=90–900, y=300–1450 safe-area check. Source and final results: [render-checks.json](../../design/instagram/render-checks.json). Each photo is decoded before capture; SVG logo lettering is shaped with HarfBuzz and converted to outlines with FontTools.

Brand board at 390 and 1440 px: document scroll width equals viewport width, zero broken images, both selected typefaces loaded. PNG board previews are in `design/brand-board-390.png` and `design/brand-board-1440.png`. Circular icon examples at 32, 44, 110 and 180 px appear in the board. These checks validate the local review artifact, not an actual Instagram profile or upload crop. No live account was inspected.

34 PNG exports: 12 logo variants, eight highlight covers, 13 artwork layouts and one 1080×1080 profile image. Feed layouts 1080×1350; stories and Reel cover 1080×1920; highlight images 1080×1080. Logo PNG dimensions preserve SVG aspect ratio. SVG sources remain editable; output logos contain outlined letters and no runtime font dependency.

## Contrast measurements

Calculated using sRGB linearization and relative luminance, with contrast = (lighter luminance + 0.05)/(darker luminance + 0.05).

| Foreground / background | Ratio | Small-text result |
|---|---|---|
| Ink / ivory | 15.37:1 | Pass 4.5:1 |
| Maroon / ivory | 9.14:1 | Pass 4.5:1 |
| Muted / ivory | 6.21:1 | Pass 4.5:1 |
| Ink / sand | 12.75:1 | Pass 4.5:1 |
| Ivory / maroon | 9.14:1 | Pass 4.5:1 |
| Ink / brass swatch | 5.59:1 | Pass 4.5:1 |
| Brass / ivory (decoration only) | 2.75:1 | Not for text |

## Checklist and file integrity

All 166 original section items mapped once, 30 calendar days validated, referenced files checked, all exported PNG headers/dimensions read and 12 outlined SVG logo outputs checked. Five release gates and sign-off remain open. The copied source master is unaltered. Local links checked for file existence; exact Markdown fragment rendering remains viewer dependent.

## Code checks

`npm run lint` passes. No application source, routes, schemas, payment handling, authentication or environment configuration changed. Production build and application integration tests were not rerun for this documentation/asset-only change; historical website test results in the canonical design file are not new evidence.

## Known limits

- Business facts, legal name, address/contact, rates/capacity, photo permissions and named committee approver remain unverified.
- The supplied real photos include people, vehicles and signs; publishing those images requires a rights/privacy review. Review artwork is not permission to publish.
- No testimonial, native video-editor preset, filmed/edited sample reel, music licence, live profile setup or security test is claimed.
- Strategy, copy, timings and operating targets are proposals; no account metric or customer conversion has been fabricated.
- Only local renders were tested. Live contact buttons, mobile Instagram crops, UTMs, analytics, booking handoff and client-owned recovery need the acceptance tests in the governance document.
