# Implementation decisions and assumptions

Source of truth: `CAPSTONE_1-9_revisi_v4.docx`. Decisions D1–D11 were approved by the team before coding (7 Dec 2026).
Demo assumptions are kept separate from the report's requirements and are configurable in `src/config/policy.js`.

## Approved decisions (D1–D11)

| # | Report | Decision in the prototype |
|---|---|---|
| D1 | Staff console (Table 6.9, Fig. 6.6, T16) | Not built – student-facing only. Staff-dependent functions are listed on the About page and below. |
| D2 | Adjustable clock for testing (Section 7.1.2) | Demo Toolkit at `#/demo`, outside the main navigation, every operation labelled simulated. |
| D3 | Walk-in check-in (Table 6.8, T17) | Implemented: scanning a verified AVAILABLE, non-held seat creates `REQUESTED → CHECKED_IN` (kind WALK_IN). |
| D4 | Reminders 30/15/5 + expiry (Table 6.2), repeat every 15 min while open (Section 5.2.1) | Both implemented. |
| D5 | Request renewal (Section 5.2.1), priority rule open (T09) | Request recorded as `PENDING_AUTHORIZATION`; the session is never extended. |
| D6 | “Enter seat number instead” (S3 wireframe) | Allowed only for the student's own HELD booking with the same seat/owner/time checks; cannot start a walk-in; logged as `MANUAL`. Limitation: typing a number does not prove presence. |
| D7 | Desk-assisted path (Section 6.2.2, T06) | Information page only (`#/help`); explicitly not approved or implemented. |
| D8 | Signed-in user (Sections 6.2.3, 6.5.1) | Demo Student A/B/C with random session IDs. No NIM, SSO, database or PIN. The v4 report does not name SSO. |
| D9 | Unspecified booking policies | Demo assumptions below, labelled in the UI as “Demo assumption”. |
| D10 | HELD state | A confirmed hold stays HELD (and the seat shows HELD) until check-in, cancel, expiry, dispute or closing. |
| D11 | Test evidence levels (Section 7.1.2) | Actual Vitest runs; results labelled “PASS (local prototype)”; backend, staff and field validation listed as not performed. |

## Demo assumptions (not in the report)

| Parameter | Value | Why |
|---|---|---|
| Freshness limit | 20 minutes | Table 6.2 requires a limit but leaves it uncalibrated. |
| Booking horizon | Same day, now to +60 min; custom HH:mm at one-minute precision | Not specified. |
| Early check-in | Not allowed before the start time | Section 5.2.1 only says early booking must not start the grace clock. |
| Session end | min(check-in + 3 h, closing time) | Table 6.10 closes all sessions at closing. |
| One active booking per session | HELD or CHECKED_IN | Implements “reject duplicate/conflicting holds”. |
| Hold cap counting | Counts advance bookings in HELD only | Table 6.8 caps “held in advance”; checked-in seats are occupied, not held. |
| Cancellation | Seat becomes UNKNOWN | Conservative reading of Table 6.1 fail-safe rules. |
| Report reasons | Occupied / belongings / broken dispute the reporter's own booking; “cannot scan” and “other” do not | S4 wireframe reasons; disputes per Table 6.1. |
| Time zone | WIB (UTC+7) for all opening-hour logic | The library is in Indonesia. |
| Simulated fixture | Seeded distribution, pinned seats for Table 6.11 scenarios | Demo only; not occupancy data. |

## Staff-dependent functions not implemented

Staff console and closure records; verifying seats after expiry, checkout or reports; setting OUT_OF_SERVICE after inspection;
desk-assisted claims; renewal approval; belongings rule enforcement; opening/closing verification walks (replaced by the labelled simulated walk);
role-based access to incident logs.

## Version 2 – shared backend and cross-device QR (change request, 7 Dec 2026)

| # | Change request | Implementation |
|---|---|---|
| V2-1 | One shared online database for laptops, phones and browsers | Supabase (PostgreSQL). `src/services/backend/` picks the shared backend when `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set; otherwise the v1 local engine runs with a red “Local demo mode” bar. localStorage is no longer authoritative in online mode (only the Supabase auth session and UI reminder history are kept there). |
| V2-2 | Demo identity without NIM/SSO | Supabase **anonymous sign-in**, one per browser/device, labelled Demo Student A/B/C. Not university authentication. |
| V2-3 | Server-side authority | All changes go through `SECURITY DEFINER` functions (`reserve_seat`, `check_in`, `check_out`, `cancel_booking`, `request_renewal`, `report_problem`, `create_handoff`, `redeem_handoff`, `revoke_device`, `process_due`). Clients have read-only RLS access; direct writes are revoked. |
| V2-4 | Concurrency | Row locks on the area (hold cap) and seat rows inside one transaction, plus partial unique indexes (one active booking per seat and per owner) and a trigger enforcing booking transitions. |
| V2-5 | Booking handoff QR | Opaque `h` + 64 hex (≈244 random bits), only its SHA-256 stored, expires after 5 minutes (demo assumption), single use, newer code supersedes older, owner-only creation, max 3 linked devices, owner can revoke. It grants booking access only and never changes booking state. Route `#/h/…`, purple card labelled “Not a seat check-in”. |
| V2-6 | Seat QR tokens | Random per-seat tokens generated inside the database (`private.seat_tokens`), never derivable from client code. Label printing needs the owner-opened toolkit or an SQL export. |
| V2-7 | Sync | Realtime `postgres_changes` (RLS-filtered) trigger a refetch of `get_snapshot()`; polling every 15 s and on focus is the fallback. A status chip shows Live sync / Sync every 15 s / offline. |
| V2-8 | Expiry and closing | `process_due()` runs inside every operation and every poll (optional pg_cron job). Expiry, checkout, cancel, closing and reports set the seat UNKNOWN, never AVAILABLE. |
| V2-9 | Shared Demo Toolkit | Clock offset, calendar, outage, reset and label printing affect everyone, so they are refused unless the project owner sets `demo_settings.toolkit_open = true` in SQL. The simulated verification walk stays available (rate-limited) because it only re-stamps fixture records. |
| V2-10 | Reminders | Computed in each browser from the server's `session_end` (30/15/5/end, then every 15 min); fired-reminder keys are UI-only data in localStorage. |
| V2-11 | Test levels | Backend tests run the real SQL on local PostgreSQL with an auth stub; a UI test drives the real pages and adapter with three simulated devices. Hosted Supabase and real phones are a manual guide (`docs/CROSS-DEVICE-TESTING.md`) and are reported as NOT EXECUTED until done. |

Residual risks: possession-based handoff (whoever scans first gains access), photographed seat labels, anonymous sessions lost when
browser data is cleared, no load testing, no campus IT/privacy review, Realtime may be blocked on some networks (polling covers it).
