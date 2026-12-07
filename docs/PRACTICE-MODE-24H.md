# Academic Practice Mode — 24/7 QR reservation (Capstone Group 3)

This is a **supervised classroom/demo override**, not a modification of the capstone report, the library's actual opening hours, campus authentication, or physical occupancy verification policy.

- Display current WIB time read-only; no Demo Clock or simulated verification/outage controls.
- Allow online reservations at any hour. A reservation defaults to **Now**, while the user can still choose any minute up to 60 minutes ahead.
- QR check-in may occur early (up to 60 minutes before the booked start) in Practice Mode. The 15-minute deadline **after the selected start time** is still enforced. Shared QR booking ownership and replay protections remain.
- Ignore fixture verification age only for records explicitly from the simulated fixture. A seat set UNKNOWN after cancellation, expiry, checkout or an incident stays UNKNOWN and cannot be offered automatically. A held/checked-in seat is never automatically AVAILABLE.
- The SQL installation also re-stamps unclaimed, non-disputed simulated fixture seats and makes most AVAILABLE, maintaining 1 OCCUPIED per Phase 1 area and examples of other states in larger areas.
- For cross-device check-in, scan on the same booking-owning phone or use the existing booking handoff to grant the receiving phone access. Anonymous Student A on two different devices is not the same authenticated booking owner.
- Sound remains foreground-browser-only: tap **Enable alarm + test** and verify audible media with the HP speaker. No promised automatic audio on a locked phone.

## Installation order

1. Back up relevant Supabase data or ensure only demonstration bookings are present. No tables are dropped by this migration.
2. Run `Capstone_Practice_Mode_24H_Supabase.sql` **once** in the existing Supabase SQL Editor (after shared QR activation).
3. In Codespaces repository root, upload and install this patch ZIP, run ESLint/tests/build.
4. Commit/push only with passing checks; verify Github Actions including online PostgreSQL tests. Test on two different devices.

## Revert to actual prototype rules

Use Supabase SQL Editor: `UPDATE public.demo_settings SET demo_practice_enabled=false WHERE id=1;`
Then refresh the website. The read-only clock page stays; full report-mode interface controls are deliberately not restored by toggling the database flag. Reinstall the previous repository version if those controls are needed.

**Do not use this demo configuration for actual library operations.**
