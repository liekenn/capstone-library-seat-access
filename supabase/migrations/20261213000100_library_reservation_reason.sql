-- Academic prototype only. Additive migration; no seat reset, timer change or history deletion.
-- Run before deploying the new website. The old endpoint stays available until step 02.

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS reservation_reason text;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS rules_accepted_at timestamptz;
-- Legacy bookings and walk-ins remain NULL. New advance holds use the validated RPC below.
CREATE OR REPLACE FUNCTION public.reserve_seat_with_reason(
  p_seat_id text, p_start_ms bigint, p_reservation_reason text, p_rules_accepted boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r jsonb; purpose text; b public.bookings;
BEGIN
  IF auth.uid() IS NULL THEN RETURN private.fail('NO_SESSION','Choose a demo student first.'); END IF;
  purpose := regexp_replace(coalesce(p_reservation_reason,''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  IF char_length(purpose) NOT BETWEEN 1 AND 200 THEN
    RETURN private.fail('INVALID_REASON','Enter an academic purpose (1–200 characters).');
  END IF;
  IF p_rules_accepted IS DISTINCT FROM true THEN
    RETURN private.fail('RULES_NOT_ACCEPTED','Please accept the library rules.');
  END IF;
  -- Existing authoritative reservation RPC: all seat locks, eligibility, cap, deadline and ownership checks stay intact.
  r := public.reserve_seat(p_seat_id, p_start_ms);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RETURN r; END IF;
  UPDATE public.bookings SET reservation_reason = purpose, rules_accepted_at = now()
  WHERE id = r->'booking'->>'id' AND owner_id = auth.uid() AND kind = 'ADVANCE' AND state = 'HELD'
  RETURNING * INTO b;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation reason could not be saved; booking transaction rolled back.'; END IF;
  RETURN jsonb_set(r, '{booking}', private.booking_json(b), false);
END $$;
REVOKE ALL ON FUNCTION public.reserve_seat_with_reason(text,bigint,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_seat_with_reason(text,bigint,text,boolean) TO authenticated;
-- Extend the currently installed serializer, rather than replacing unrelated snapshot or QR functions.
DO $patch$
DECLARE def text; marker text := '''id'', b.id,'; addition text;
BEGIN
  SELECT pg_get_functiondef('private.booking_json(public.bookings)'::regprocedure) INTO def;
  IF position('b.reservation_reason' in def) = 0 THEN
    IF (length(def) - length(replace(def, marker, ''))) <> length(marker) THEN
      RAISE EXCEPTION 'Unexpected booking_json definition; stop and inspect. No changes committed.';
    END IF;
    addition := marker || E'\n    ''reservationReason'', CASE WHEN private.can_access(b.id, auth.uid()) THEN b.reservation_reason ELSE NULL END,';
    EXECUTE replace(def, marker, addition);
  END IF;
END $patch$;
NOTIFY pgrst, 'reload schema';

-- Run ONLY after the new website is deployed and a test booking saved its reason.
-- Prevent older cached clients from bypassing mandatory reason via the two-argument endpoint.

DO $$ BEGIN
 IF to_regprocedure('public.reserve_seat_with_reason(text,bigint,text,boolean)') IS NULL THEN
   RAISE EXCEPTION 'Run 01_INSTALL_SUPABASE.sql first.';
 END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.reserve_seat(text,bigint) FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
