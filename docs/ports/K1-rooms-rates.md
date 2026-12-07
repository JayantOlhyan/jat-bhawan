# Port plan K1: rooms and rates

Source: `origin/backend/supabase` (the old line; never merge it). The work is ported by hand onto main's model.

## What the old line has
- A `resources` table (kind `hall` | `room`, slug, Hindi/English names and descriptions, capacity, `units` = number of identical rooms, facilities, rules, `is_active`), plus `resource_media` for photos.
- A `rates` table (resource, slot — rooms use `night` — `amount_paise`, `advance_percent`, `deposit_paise`, optional seasonal `valid_from`/`valid_to`, labels).
- `/[locale]/rooms`: a list of room types with the rate per night, and a `RoomBooking` form (dates, rooms, quote).
- `src/lib/data/pricing.ts` (pure quote + free-unit maths, unit-tested) and `components/booking/QuoteBox.tsx` and `useQuote.ts`.
- Admin → Halls & rooms (`HallsAdmin.tsx`): edit resources and rates.

## How main differs
- Main has **one hall** and no rooms. `bookings` is `(date, slot)` with a clash trigger and office-entered `amount_paise` / `advance_paise`. There is no `resources` table, and the old line's `payments` ledger does not exist on main.
- The old `bookings` is `(resource_id, date_from, date_to, units)` with a capacity trigger. **Replacing main's bookings table before launch would put the hall calendar at risk.** Don't.

## Plan (after launch)
1. **Migration `00NN_rooms.sql`, additive only:**
   - `rooms` (slug, `name_hi/en`, `description_hi/en`, `capacity`, `units`, `facilities_hi/en text[]`, `rules_hi/en`, `is_active`, `sort_order`);
   - `room_rates` (`room_id`, `amount_paise`, `valid_from/to`, `label_hi/en`);
   - `room_bookings` (`room_id`, `date_from`, `date_to` inclusive, `units`, `status` `enquiry|tentative|confirmed|rejected|cancelled`, name, mobile, guests, message, `admin_note`, `amount_paise`, `advance_paise`);
   - a capacity trigger ported from `check_booking_capacity` (advisory lock per room, sum of units per day).
   - The hall's `bookings` table stays as it is.
2. **Repos:** `rooms.listPublic()`, `rooms.calendar(roomId, from, to)` (bounded like `bookings.publicCalendar`, at most 93 days), `rooms.createEnquiry()` (with the D rate limit and honeypot), plus admin CRUD. Add them to `rpc.ts` with Zod argument schemas.
3. **Pure maths:** port `pricing.ts` (`eachDay`, `rateFor`, `freeUnits`, `quoteFor`) and its tests unchanged. Drop the `hold` status: main has no online advance yet (see K2).
4. **Pages:**
   - `/[locale]/rooms` (ISR, tag `rooms`), reusing main's `PageHeader`, cards and `ContactValue`.
   - The enquiry form follows `HallBooking` (keys for types, 44 px targets, Hindi first).
   - Nav item only when at least one room is active.
5. **Admin:** Rooms page (English-only, like the rest of the admin) with rooms, rates and photos (reuse main's photo upload).
6. **Client data needed, never invented:** room types, numbers, capacities, facilities, rules and every rate.
   - Until supplied, `/rooms` shows "जल्द उपलब्ध / Coming soon" (`Common.comingSoon`) and is left out of the nav and sitemap.
7. **Tests:**
   - pricing unit tests (ported);
   - e2e: enquiry → admin confirm → calendar shows the room taken, and a second booking over capacity is refused (409);
   - SQL check of the capacity trigger under two concurrent inserts.

## Size and risk
About 900 lines in total, with one additive migration. No change to hall bookings. **Not before the 13 Dec launch.**
