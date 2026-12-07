# Seat Access – Adam Kurniawan Library (Academic Prototype)

Student-facing **controlled prototype** of **Concept 1: QR-Based Seat Reservation** from the Industrial Engineering Capstone Design report
**“Library Seat Availability and User Access”** (President University, Group 3, report `CAPSTONE_1-9_revisi_v4.docx`).

> **Academic prototype only.** Seat statuses come from a simulated verification fixture, not live library occupancy. Demo student
> sessions (A/B/C, anonymous sign-ins) are not university authentication. Rules such as the 15-minute grace, 3-hour session and 50% hold cap are
> proposed design parameters, not approved library policy. This is not an official President University or library service.

Concepts 2 (Automatic Occupancy Detection) and 3 (Virtual Queue and Seat Allocation) remain separate alternatives in the report and are
**not** implemented here.

**Version 2** adds a shared Supabase backend: a booking made on a laptop can be opened on a phone with a one-time **handoff QR**, and the
phone then checks in by scanning the **seat QR**. Reservations, check-ins, expiry and reports are decided by PostgreSQL functions with
row locks, unique indexes and row-level security. Without Supabase settings the site falls back to the v1 single-browser demo and says so
in a red bar.

---

## Quick start

Requirements: Node.js 20 or newer (tested with Node 22) and npm.

```bash
npm install        # install dependencies
cp .env.example .env.local   # optional: add your Supabase URL + publishable key for the shared backend
npm run dev        # start the dev server → http://localhost:5173/capstone-library-seat-access/
npm run lint       # ESLint
npm test           # Vitest: domain rules, T01–T17, UI journey (+ backend tests when TEST_DATABASE_URL is set)
npm run test:db    # only the backend tests (needs TEST_DATABASE_URL → a throwaway local PostgreSQL superuser)
npm run db:seed    # regenerate supabase/migrations/…_seed.sql and supabase/setup-all.sql
npm run test:report  # runs the tests and regenerates tests/TEST_RESULTS.md from the actual run
npm run build      # production build into dist/
npm run preview    # serve dist/ locally → http://localhost:4173/capstone-library-seat-access/
```

## Deploying to GitHub Pages

The repository is ready for GitHub Pages through GitHub Actions (`.github/workflows/deploy.yml`).

1. Create a repository named **`capstone-library-seat-access`** on GitHub and push this project to the `main` branch.
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Every push to `main` runs lint, tests and the build, then deploys `dist/`. You can also run it manually from the **Actions** tab.
4. The site appears at `https://<your-username>.github.io/capstone-library-seat-access/`.

Routing uses `HashRouter` (URLs like `…/#/find`), so refreshes and QR deep links work on GitHub Pages without server rewrites.
The Vite `base` defaults to `/capstone-library-seat-access/`; the workflow sets it from the repository name automatically. For another
host, build with `VITE_BASE=/your-path/ npm run build` (or `VITE_BASE=./` for a relative build).

A step-by-step guide in Indonesian is in [`docs/PANDUAN-DEPLOY.md`](docs/PANDUAN-DEPLOY.md).

### Connecting the shared backend (Supabase)

Beginner guide (Indonesian): [`docs/SUPABASE-SETUP.md`](docs/SUPABASE-SETUP.md). In short:

1. Create a Supabase project, run [`supabase/setup-all.sql`](supabase/setup-all.sql) once in the SQL Editor (or `supabase db push` with the CLI
   using `supabase/migrations/`).
2. Enable **Authentication → Allow anonymous sign-ins**.
3. Provide exactly two public values – locally in `.env.local`, on GitHub as **repository variables** (Settings → Secrets and variables →
   Actions → Variables): `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`).
   Never use the secret / service_role key or the database password; the app refuses a secret key and the workflow fails if one is in the build.
4. Optional: `update public.demo_settings set toolkit_open = true;` during a supervised demo to enable shared clock/reset/label printing;
   set it back to `false` afterwards. Optional pg_cron job: `supabase/optional/pg_cron_process_due.sql`.

Manual cross-device test guide (scenarios A–J): [`docs/CROSS-DEVICE-TESTING.md`](docs/CROSS-DEVICE-TESTING.md).

## Using the demo

1. **Choose a demo student** (header → *Demo session*). No NIM, password or personal data. With the shared backend each browser/phone is
   its own anonymous session.
2. **S1 Find a Seat** – filter by type, pick an area, see counts by physical status with timestamps and a schematic seat map.
3. **S2 Seat Detail** – see physical status vs booking state, evidence source and rules; reserve with a start time (now or up to 60 min ahead).
4. **S3 Check In** – scan the seat label with the camera, use the labelled *Demo scan*, or the seat-number fallback for your own hold.
   Without a hold, scanning an available seat performs a **walk-in check-in**.
5. **My Session** – non-dismissible banner, countdown, reminders at 30/15/5 minutes and at the end (then every 15 minutes), checkout,
   and *Request renewal* (always stays PENDING).
6. **S4 Report a Problem** – the seat becomes UNKNOWN, offers are suppressed, the case shows **Pending Staff Verification**.
7. **Open on your phone** (shared backend) – after reserving, *Show handoff QR* on the laptop; scan it with the phone (`#/h/…`), tap
   *Open booking on this device*. The phone now has the same booking (still HELD) and checks in by scanning the seat label.

The **Demo Toolkit** (`#/demo`, footer link, not in the main navigation) is for academic testing: adjustable clock, term/semester-break
calendar, simulated verification walk, simulated outage, printable QR labels, an in-browser runner for the report scenarios, the audit log
and a full reset.

**Tip:** if the library is closed at your real time (evenings, weekends), use *Demo Toolkit → Jump to next weekday 12:30 WIB*. If the
simulated verification is older than 20 minutes, statuses become UNKNOWN by design – run a new simulated verification walk.
In local mode, open two browser tabs as Student A and Student B to test wrong-user and duplicate-hold cases; with the shared backend use
two devices or a private window.

## Architecture

```
src/
├── config/policy.js        Parameter register with provenance (report proposal / confirmed / demo assumption)
├── data/                   areas.js (Tables 6.7, 6.8) · registry.js (199 records, opaque QR tokens) · demoFixture.js (SIMULATED)
├── domain/                 Pure rule engine – no React, fully unit-tested
│   ├── constants.js        Booking states, physical statuses, evidence sources, report reasons
│   ├── bookingMachine.js   Allowed booking transitions (Table 6.1)
│   ├── seatStatus.js       Fail-closed physical status (freshness, outage, closing, incidents), area counts
│   ├── engine.js           reserve · cancel · checkIn (QR / manual / walk-in) · checkout · renewal · report · tick (expiry, closing, reminders)
│   ├── scenarios.js        Scripted T01–T05, T07, T11–T14, T17 scenarios (used by tests and the Demo Toolkit)
│   └── time.js             WIB opening hours and formatting
├── services/
│   ├── backend/            index.js (chooses backend) · onlineBackend.js (Supabase RPC, anonymous auth, Realtime + polling)
│   │                       · localBackend.js (v1 engine, local only) · mapSnapshot.js (server snapshot → UI state)
│   └── store.js · qrToken / qrScanner / qrImage · notifications
├── hooks/useDemo.jsx       Context: view state, server-synced clock, demo session, actions, 1-second tick, toasts
├── components/handoff/     HandoffPanel (one-time device-transfer QR, visibly distinct from seat labels)
├── components/             layout (header, session banner, footer) · seats (map, area card) · booking · ui
└── pages/                  Home, S1–S4, My Booking, My Session, HandoffRedeem, How It Works, Rules, About, Help, Sign-in, Demo Toolkit, Labels
supabase/
├── migrations/             1 schema + RLS · 2 server functions · 3 seed (generated) · 4 realtime publication
├── setup-all.sql           all migrations in one file for the SQL Editor (generated)
├── optional/               pg_cron job for expiry without any open browser
└── tests/auth_stub.sql     LOCAL TEST ONLY: minimal auth.uid()/roles so the SQL runs on plain PostgreSQL
```

- **Two state machines.** Booking: `REQUESTED → HELD → CHECKED_IN → CHECKED_OUT`, plus `CANCELLED`, `EXPIRED`, `DISPUTED`
  (`REQUESTED → CHECKED_IN` only for walk-in). Physical: `AVAILABLE, OCCUPIED, BELONGINGS_ONLY, TEMPORARILY_UNATTENDED, HELD,
  OUT_OF_SERVICE, UNKNOWN`. Expiry, cancellation and checkout never set AVAILABLE.
- **Check-in validation.** Opaque token → seat; active HELD booking of the same demo session; seat match; window
  `[start, start + 15 min)`; one-time request ID (replay rejected). Wrong-seat scans keep the hold and log a flag.
- **Time.** All deadlines are absolute timestamps; the UI clock recomputes every second and on tab focus.
- **Shared backend.** Every write is a Postgres function; clients only read through RLS. `get_snapshot()` returns seats (with an
  anonymous claim summary), the caller's bookings and linked devices, incidents and server time; the UI maps it into the same state shape
  the v1 rule helpers use, so screens are unchanged. What production would still need: [`docs/production-backend-plan.md`](docs/production-backend-plan.md).

## Testing

`npm test` runs the automated suite; the latest actual run is in [`tests/TEST_RESULTS.md`](tests/TEST_RESULTS.md).

- `tests/domain/*` – registry, WIB hours, engine guards, report tests T01–T05, T07, T11–T14, T17 (local rule engine).
- `tests/ui/journey.test.jsx` – T15 S1 → S2 → reserve → S3 → S4 in jsdom (local mode).
- `tests/db/backend.test.js` – **scenarios A–J and RLS** against the real SQL migrations on PostgreSQL with a Supabase auth stub;
  separate connections act as separate devices; concurrency tests fire real simultaneous transactions.
- `tests/db/crossDeviceUi.test.jsx` – the real pages + online adapter with three simulated devices on one database (laptop reserve →
  phone handoff → phone seat-QR check-in → laptop update → checkout; refresh restore).

The `tests/db` files are skipped unless `TEST_DATABASE_URL` points to a throwaway PostgreSQL superuser (the GitHub workflow starts one).
They do **not** exercise hosted Supabase (Auth, PostgREST, Realtime) or real phones – that is the manual guide
[`docs/CROSS-DEVICE-TESTING.md`](docs/CROSS-DEVICE-TESTING.md). Not executed: T06, T08, T09, T10, T16. A PASS here is not a field result.

## Limitations

- **Local mode is single-browser.** Without Supabase settings, data lives in one browser's localStorage (red bar shown).
- **Not authentication.** Anonymous demo sessions only bind bookings to a device. Clearing browser data loses access to its bookings.
- **Handoff is possession-based.** Whoever scans the handoff QR first (within 5 minutes) gets access to that booking. Show it only to
  your own phone; the booking device can remove linked devices.
- **Seat labels.** A photographed label can still be used by the booking holder; when the shared toolkit is open, label tokens are visible
  to any visitor – close it after printing.
- **Demo backend.** Not load-tested, not reviewed by campus IT; the shared Demo Toolkit (when opened) affects everyone.
- **Simulated status.** The fixture is invented; layout is a schematic, not a surveyed floor plan.
- **Staff side not built.** Verification, OUT_OF_SERVICE marking, desk claims, renewal approval and the staff console are documented only.
- **Notifications.** The in-app banner is primary; browser notifications are optional and may be blocked.
- **Photo.** The homepage photo is from the library's official website; republication permission is **not confirmed**
  (see [`docs/photo-credit.md`](docs/photo-credit.md)). Replace it or obtain written permission before public deployment.

More: [`docs/assumptions-and-decisions.md`](docs/assumptions-and-decisions.md) · [`docs/requirements-trace.md`](docs/requirements-trace.md)
