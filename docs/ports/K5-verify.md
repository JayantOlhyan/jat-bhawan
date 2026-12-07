# Port plan K5: /verify

Source: `origin/backend/supabase`: `/[locale]/verify/[[...code]]` and a `verify.lookup(code)` view over certificate codes and member card codes.

## Scope of this PR (implemented)
- **`/[locale]/verify`** (`/verify?code=…` and `/verify/<code>`): one box. Paste a receipt number, a member card code or a certificate code.
- **What it checks on main today:**
  - **Receipt number** (`JBN/2026-27/0001`, or a register entry `LIST-0235`).
    - Valid → receipt no., date ("Old register" for register rows), fund, the name as the donor wall shows it ("Anonymous" for anonymous donors), and the amount **only when the donor chose to show it**.
    - A voided receipt says so.
    - Receipt numbers are sequential, so nothing is shown that the donor wall doesn't already show.
  - **Member card code** (16 hex characters, from 0009) → the member's name, member no., valid till, and a link to their card page.
  - **Certificate code:** answered as not found until K4 adds codes. The lookup has a slot for it.
- `noindex`. Lookups are rate-limited (D's limiter, 30 per IP per 10 minutes) because the page answers by guessable receipt number.
- Strings in `Verify.*` in both languages.

## Not in this PR
- Certificate codes (K4).
- A QR on receipts pointing here: it can be added once the office wants it. Receipts already link to their own page.
