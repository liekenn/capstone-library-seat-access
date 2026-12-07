-- CAPSTONE GROUP 3: PRACTICE MODE (simulation only)
-- Install AFTER the shared-demo QR SQL that has already returned shared_qr_active=true.
-- Preserves existing bookings/IDs/tokens, RLS and anonymous sign-ins.
-- This deliberately changes published-hour and early-check-in assumptions FOR THE ACADEMIC DEMO ONLY.
-- It must not be described as approved library policy or used for actual library operations.
BEGIN;

ALTER TABLE public.demo_settings
  ADD COLUMN IF NOT EXISTS demo_practice_enabled boolean NOT NULL DEFAULT false;

-- A narrowly scoped switch: other functions continue to enforce ordinary report rules
-- when this flag is false. SECURITY DEFINER means clients never get direct table writes.
CREATE OR REPLACE FUNCTION private.demo_practice_enabled() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE((SELECT demo_practice_enabled FROM public.demo_settings WHERE id = 1), false);
$$;

-- Practice mode uses the actual clock, but without library opening-hour restrictions.
CREATE OR REPLACE FUNCTION private.app_now() RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN private.demo_practice_enabled() THEN now()
    ELSE now() + make_interval(secs => coalesce((select clock_offset_ms from public.demo_settings where id = 1), 0) / 1000.0)
  END;
$$;

CREATE OR REPLACE FUNCTION private.is_open(p_at timestamptz, p_calendar text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT private.demo_practice_enabled() OR (
    EXTRACT(ISODOW FROM p_at AT TIME ZONE 'Asia/Jakarta') BETWEEN 1 AND 5
    AND (EXTRACT(HOUR FROM p_at AT TIME ZONE 'Asia/Jakarta') * 60
       + EXTRACT(MINUTE FROM p_at AT TIME ZONE 'Asia/Jakarta')) >= 8*60
    AND (EXTRACT(HOUR FROM p_at AT TIME ZONE 'Asia/Jakarta') * 60
       + EXTRACT(MINUTE FROM p_at AT TIME ZONE 'Asia/Jakarta')) < private.close_minutes(p_calendar)
  );
$$;

-- Only for demo: allow full three-hour sessions even outside usual library opening hours.
CREATE OR REPLACE FUNCTION private.closing_at(p_at timestamptz, p_calendar text) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN private.demo_practice_enabled() THEN p_at + interval '4 hours'
    ELSE (date_trunc('day', p_at AT TIME ZONE 'Asia/Jakarta')
      + make_interval(mins => private.close_minutes(p_calendar))) AT TIME ZONE 'Asia/Jakarta'
  END;
$$;

-- Demo practice needs neither repeated verification walks nor waiting for a future-start
-- booking before trying a QR. Booking owner/token/replay/expiry checks remain unchanged.
CREATE OR REPLACE FUNCTION private.param(p_key text) RETURNS interval
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE p_key
    WHEN 'arrival_grace' THEN interval '15 minutes'
    WHEN 'max_session' THEN interval '3 hours'
    WHEN 'freshness_limit' THEN CASE WHEN private.demo_practice_enabled()
      THEN interval '3650 days' ELSE interval '20 minutes' END
    WHEN 'booking_horizon' THEN interval '60 minutes'
    WHEN 'handoff_ttl' THEN interval '5 minutes'
    WHEN 'early_checkin' THEN CASE WHEN private.demo_practice_enabled()
      THEN interval '60 minutes' ELSE interval '0 minutes' END
  END;
$$;

-- One shared setting change, without deleting reservations or changing the QR token.
UPDATE public.demo_settings SET
  demo_practice_enabled = true,
  toolkit_open = false,
  clock_offset_ms = 0,
  outage = false,
  calendar = 'term',
  fixture_loaded_at = now(),
  updated_at = now()
WHERE id = 1;

-- Populate majority AVAILABLE for presentation WITHOUT altering active holds, confirmed
-- check-ins, disputed/pending-incidents, or seats that already became UNKNOWN after expiry.
-- Exactly 1 OCCUPIED per Phase 1 area in the fixture; larger areas retain examples of
-- belongings, temporarily unattended, out of service and unknown.
WITH ranked AS (
 SELECT ss.seat_id, ss.area_id,
   row_number() OVER (PARTITION BY ss.area_id ORDER BY ss.seat_id) AS n,
   count(*) OVER (PARTITION BY ss.area_id) AS area_count
 FROM public.seat_status ss
 JOIN public.seats s ON s.id = ss.seat_id
 WHERE s.phase = 'PHASE_1'
)
UPDATE public.seat_status ss
SET status = CASE
  WHEN ranked.n = 1 THEN 'OCCUPIED'
  WHEN ranked.area_count > 6 AND ranked.n = 2 THEN 'BELONGINGS_ONLY'
  WHEN ranked.area_count > 6 AND ranked.n = 3 THEN 'TEMPORARILY_UNATTENDED'
  WHEN ranked.area_count > 6 AND ranked.n = 4 THEN 'OUT_OF_SERVICE'
  WHEN ranked.area_count > 6 AND ranked.n = 5 THEN 'UNKNOWN'
  ELSE 'AVAILABLE' END,
  verified_at = CASE WHEN ranked.area_count > 6 AND ranked.n = 5 THEN NULL ELSE now() END,
  evidence = CASE WHEN ranked.area_count > 6 AND ranked.n = 5 THEN 'NOT_VERIFIED' ELSE 'SIMULATED_FIXTURE' END,
  reason = CASE WHEN ranked.area_count > 6 AND ranked.n = 5 THEN 'Practice fixture: seat not verified' ELSE NULL END,
  updated_at = now()
FROM ranked
WHERE ranked.seat_id = ss.seat_id
  AND ss.claim_state IS NULL
  AND ss.evidence IN ('SIMULATED_FIXTURE', 'NOT_VERIFIED')
  AND NOT EXISTS (SELECT 1 FROM public.incidents i
    WHERE i.seat_id = ss.seat_id AND i.status = 'PENDING_STAFF_VERIFICATION');

-- Include mode in every device's snapshot so React knows rules match the database.
create or replace function public.get_snapshot() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_now timestamptz; d public.demo_settings;
begin
  perform public.process_due();
  v_now := private.app_now();
  select * into d from public.demo_settings where id = 1;
  return jsonb_build_object(
    'serverNow', private.ms(now()), 'appNow', private.ms(v_now),
    'settings', jsonb_build_object('calendar', d.calendar, 'outage', d.outage, 'clockOffsetMs', d.clock_offset_ms,
                                   'toolkitOpen', d.toolkit_open, 'demoPractice', d.demo_practice_enabled, 'fixtureLoadedAt', private.ms(d.fixture_loaded_at)),
    'profile', (select jsonb_build_object('userId', pr.id, 'label', pr.demo_label) from public.profiles pr where pr.id = v_uid),
    'seats', (select jsonb_object_agg(s.seat_id, jsonb_build_object(
                'status', s.status, 'verifiedAt', private.ms(s.verified_at), 'evidence', s.evidence, 'reason', s.reason,
                'incidentId', s.incident_id, 'claimState', s.claim_state, 'claimKind', s.claim_kind,
                'claimCreatedAt', private.ms(s.claim_created_at), 'claimStartAt', private.ms(s.claim_start_at),
                'claimGraceDeadline', private.ms(s.claim_grace_deadline), 'claimCheckedInAt', private.ms(s.claim_checked_in_at),
                'claimSessionEnd', private.ms(s.claim_session_end)))
              from public.seat_status s),
    'bookings', coalesce((select jsonb_agg(private.booking_json(b) order by b.created_at)
                 from public.bookings b where v_uid is not null and private.can_access(b.id, v_uid)), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('bookingId', a.booking_id, 'userId', a.user_id, 'role', a.role,
                                  'grantedAt', private.ms(a.granted_at), 'isMe', a.user_id = v_uid))
                 from public.booking_access a where a.revoked_at is null and v_uid is not null and private.can_access(a.booking_id, v_uid)), '[]'::jsonb),
    'incidents', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'seatId', i.seat_id, 'areaId', i.area_id, 'reason', i.reason,
                                  'note', case when i.reporter_id = v_uid then i.note else null end, 'createdAt', private.ms(i.created_at), 'bookingId', i.booking_id, 'status', i.status,
                                  'mine', i.reporter_id = v_uid) order by i.created_at)
                 from public.incidents i), '[]'::jsonb)
  );
end $$;

COMMIT;

-- Expected: true / true / 60 minutes and a nonzero count of AVAILABLE demo seats.
SELECT
  private.demo_practice_enabled() AS practice_enabled,
  private.is_open(now(), 'term') AS open_for_demo,
  private.param('early_checkin') AS early_checkin_allowed,
  (SELECT count(*) FROM public.seat_status ss JOIN public.seats s ON s.id=ss.seat_id
    WHERE s.phase='PHASE_1' AND ss.status='AVAILABLE' AND ss.claim_state IS NULL) AS simulated_available;
