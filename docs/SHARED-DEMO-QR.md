# ONE shared check-in QR for the academic demo

## What changes

- Printable `shared-demo-seat-qr.png` is **outside** the website UI; the QR-label page is removed.
- The very same QR works for the four Phase 1 categories (84 seats), **only when the scanning user's authorized HELD booking exists**.
- Check-in start time, the 15-minute grace period, replay detection, and Supabase session permissions still apply.
- A camera scan within the website or the phone Camera app (opening the link) both work.
- The laptop→phone booking handoff remains separate and optional; a different phone still needs booking authorization before check-in.
- No new backend tables or RLS grants. Normal individual seat QR tokens remain supported, but their UI listing was removed.

## Important limitation

**Shared QR = a demo shortcut, NOT physical verification of the selected seat.** Anyone with an authorized booking and this public QR can attempt check-in from elsewhere. This departs from the report's seat-specific QR requirement, so demonstrate it openly as a prototype limitation, never as verified on-site check-in.

## Deploy

1. Run `supabase/migrations/20261207000500_shared_demo_qr.sql` **once** in the existing project's Supabase SQL Editor. It only replaces `public.check_in()` and does not reset bookings.
2. Commit and push source changes through Codespaces. Check GitHub Actions build/deploy.
3. Print/show `shared-demo-seat-qr.png` (it is kept as a separate file, not added to the GitHub site).
4. In the website: choose a demo student, reserve a Phase 1 seat, and reach its valid check-in window.
5. Open Check In → Camera on a phone and scan the QR image from a second screen. Or use the phone Camera app and confirm check-in after opening the link.
6. Expected: CHECKED_IN → My Session for **the seat already in the user's booking**.
7. Without a booking: `DEMO_BOOKING_REQUIRED`. Before start: `TOO_EARLY`. After grace: `GRACE_EXPIRED`. A booking from a different session without handoff remains unauthorized.

Shared QR URL:
`https://liekenn.github.io/capstone-library-seat-access/#/c/qaklshared2026demo`
