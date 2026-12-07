# Backend: what is implemented and what production would still need

Version 2 implements the shared backend that version 1 only proposed (see `supabase/migrations/`, `docs/SUPABASE-SETUP.md` and
the V2 table in `docs/assumptions-and-decisions.md`): Supabase anonymous sessions, RLS, server-side `SECURITY DEFINER` functions with
row locks and unique indexes, server-side seat tokens, one-time booking handoff, Realtime with polling fallback, and lazy/optional
pg_cron expiry processing.

Still required before any real library deployment (not done, and not claimed):

1. **Real authentication** – campus SSO or another approved identity, only after IT and privacy approval (OI-4, OI-8). Anonymous demo
   sessions must be replaced; NIM must not be stored unless approved.
2. **Staff roles and console** – verification after expiry/checkout/report, OUT_OF_SERVICE marking, incident closure, renewal approval,
   desk-assisted claims (T06, T16). None of this exists in the student-facing prototype.
3. **Approved policy values** – grace, session length, hold caps, freshness limit, handoff lifetime are proposed/demo parameters.
4. **Operational review** – load testing, monitoring, backups, rate limits/CAPTCHA for sign-ups, data-retention rules for the audit log,
   security review of the SQL functions, and physical label design/placement approved by the library.
5. **Field validation** – the paired status audit, staff time study and pilot in report Chapter 7 (R1–R10).
