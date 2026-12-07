# Port plan K2: hall booking with advance

Source: `origin/backend/supabase` (the old line; never merge it).

## What the old line has
- Online hall booking:
  1. A quote from `rates` (`advance_percent`, `deposit_paise`);
  2. a **hold** (`status = 'hold'`, `hold_expires_at`, `trust_settings.booking_hold_minutes`);
  3. payment of the advance through the shared `payments` ledger (gateway or manual UPI + UTR);
  4. `expire_holds()` to release unpaid holds.
- `/api/pdf/booking/[id]`: a booking confirmation PDF (`@react-pdf/renderer`).

## What main already has
- `bookings.amount_paise` and `advance_paise` are **entered by the office** in Admin → Bookings ("rent, advance, notes").
- The public form makes an **enquiry** only; the office confirms by phone.
- Donations already have gateway checkout (`/api/donate` → Razorpay → `/api/donate/verify` + webhook) and manual UPI with the UTR guard (0008).

## Plan (after launch, and after K1's rates exist)
1. **Rates first.** An advance can only be asked for once the hall's rent is known. Today it is client data that has not been supplied. Store it as `hall_rates` (slot, `amount_paise`, `advance_percent`, optional season), or as a `room_rates` row for the hall if K1 lands first.
2. **Migration, additive:**
   - `bookings.status` gains `hold`, plus columns `hold_expires_at`, `payment_ref`, `paid_at`;
   - the clash trigger treats an unexpired `hold` like `tentative`;
   - `expire_holds()` runs from the enquiry and calendar reads (no cron).
   - The 0008 UTR guard is extended to booking advances: one UTR, one live payment across donations and bookings.
3. **Flow:**
   1. The visitor picks a date and slot and sees the quote (rent, advance %).
   2. `POST /api/hall/book` creates a `hold` for N minutes (rate-limited; honeypot).
   3. Payment goes through the same path as donations: Razorpay order or manual UPI QR (`upiLink` from group B) + UTR.
   4. On proof (signature, webhook, or office verification) the booking becomes `tentative`/`confirmed` with `advance_paise` and `paid_at`.
   5. `revalidatePath("/hall")`, then a WhatsApp/SMS confirmation through `src/lib/notify`.
   - With manual UPI on and no UPI ID, the hall form stays enquiry-only, like `/donate` (group B).
4. **Confirmation document:** reuse main's Chromium PDF route pattern (`/api/receipts/[id]/pdf`) for `/api/bookings/[id]/pdf`. Don't add `@react-pdf/renderer`, so there is only one PDF stack.
5. **Client data needed:** the rent per slot, advance %, security deposit, cancellation and refund rules (`/refund` wording), and the hold length.
6. **Tests:**
   - unit: quote and advance maths;
   - e2e: hold → test payment → confirmed;
   - e2e: an expired hold frees the date;
   - e2e: two holds on the same slot → the second gets 409;
   - e2e: a reused UTR is refused.

## Size and risk
About 700 lines plus one migration. It touches payments and the hall calendar. **Not before launch.** It needs the rent and the refund rules from the client.
