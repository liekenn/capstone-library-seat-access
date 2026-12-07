# Requirement-to-feature trace

| Report source | Requirement | Where in the code | Test |
|---|---|---|---|
| 6.1.2 | Separate booking and physical state machines | `domain/constants.js`, `bookingMachine.js`, `seatStatus.js` | engine tests, T03, T04 |
| Table 6.1 | REQUESTED → HELD only for eligible, recent, available seat within cap | `engine.reserve` (local) · `public.reserve_seat` with row locks + unique indexes (shared) | T01, T13, T15, Scenario C |
| Table 6.1 | HELD → CHECKED_IN: token, user session, booking, window, no replay | `engine.checkIn` | T02, T11 |
| Table 6.1 | HELD → EXPIRED, no AVAILABLE assertion | `engine.tick`, `seatStatus.effectiveStatus` | T03 |
| Table 6.1 | Checkout not automatically AVAILABLE | `engine.checkout` | T04 |
| Table 6.1 | Mismatch → DISPUTED, UNKNOWN, offers suppressed | `engine.reportProblem` | T05 |
| Table 6.1 | Outage: no irreversible transition | `state.outage` guards | T07 |
| 6.5.1 / 6.7 | 199 records, permanent IDs, Phase 2/SVC loaded but not reservable | `data/registry.js` | registry tests, T11, T12 |
| 6.5.1 | QR carries an opaque token, not the seat ID | `registry.tokenForSeat`, `services/qrToken.js` | T11 |
| 6.7A / 6.10 | UNKNOWN until verified; simulated fixture labelled | `data/demoFixture.js`, `seatStatus.js` | T15 |
| 6.8 | Caps 20/3/7/12 (42); 42 kept for walk-in | `data/areas.js`, `engine.reserve` | T13 |
| 6.8 | Separate pools, type compatibility, no table holds | `engine.findAlternatives`, `SeatMap` | T14 |
| 6.8 / 5.2.1 | Walk-in check-in | `engine.checkIn` (walk-in branch) | T17 |
| 5.2.1 / 6.2 | 15-min grace from start time | `policy.arrivalGraceMs` | T03, engine tests |
| 6.2 / 5.2.1 | 3-h session; reminders 30/15/5, end, +15 repeats | `engine.reminderSchedule`, `dueReminders` | T04 |
| 5.2.1 | Non-dismissible session banner with countdown and actions | `components/layout/SessionBanner.jsx` | T15 |
| 6.9 S1 | Type/area filters, counts by state, timestamps, map, desk help | `pages/FindSeat.jsx` | T15 |
| 6.9 S2 | ID, type, state, evidence, booking state, rules, reserve/another/report | `pages/SeatDetail.jsx` | T15 |
| 6.9 S3 | Booking ID, deadline, camera/demo scan, checks, seat-number fallback | `pages/CheckIn.jsx` | T02, T15 |
| 6.9 S4 | Reason list, what happens next, Pending Staff Verification | `pages/ReportProblem.jsx` | T05, T15 |
| 6.10 / C4 | Opening hours, closing reset | `domain/time.js`, `engine.tick` | time and engine tests |
| 6.2.3 / C5 | Minimal data, pseudonymous session IDs | `engine.createInitialState` | review |
| C6 | Accessibility: text + icon statuses, keyboard, focus, reduced motion | `styles`, `ui/StatusPill.jsx`, `ui/Dialog.jsx` | manual review |
| 6.5.2 | Schematic, not a floor plan | `SeatMap`, S1 label | review |
| 6.9 / T16 | Staff console | not implemented (D1) | not executed |

## Shared backend (v2)

| Report reference | Requirement | Where | Evidence |
|---|---|---|---|
| Table 6.1 atomic lock | One active booking per seat, no double hold across devices | `reserve_seat` (area + seat `for update`), `bookings_one_active_per_seat/owner` | tests/db Scenario C |
| Section 6.5.1 | Token resolved server-side; user, booking, seat, window, replay checked | `check_in`, `private.seat_tokens`, `private.used_requests` | tests/db Scenarios A, B, D, E |
| Table 6.1 fail-safe | Expiry/checkout/report never assert AVAILABLE | `process_due`, `check_out`, `report_problem`, `set_seat_unknown` | tests/db Scenarios F, G, H |
| Section 6.2.3 | Authenticated booking context | Supabase anonymous sessions + RLS on bookings/access/incidents | tests/db Scenario D |
| Change request | Laptop → phone handoff, single-use, expiring | `create_handoff`, `redeem_handoff`, `revoke_device` | tests/db Scenarios A, I; UI journey |
