-- ONE-TIME ACTIVATE/REPAIR: shared academic QR for Supabase (existing project).
-- This is NOT a reset. It does not delete data or disable RLS.
-- Run in Supabase SQL Editor as the project owner, not in GitHub/Codespaces.
-- IMPORTANT: A shared QR is an academic shortcut. It cannot prove physical location.
-- Existing session owner, start-time, grace deadline and replay checks remain.

BEGIN;
-- Incremental migration. Run ONLY THIS FILE on the existing Supabase project.
-- A shared QR is a demonstration shortcut, NOT physical seat verification.
-- No schema changes, data deletion or privileges added.

create or replace function public.check_in(p_token text, p_seat_number text, p_method text, p_request_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_now timestamptz; d public.demo_settings; s public.seats; p public.profiles;
  mine public.bookings; other public.bookings; ss public.seat_status; e record; b public.bookings; v_id text;
  v_method text := upper(coalesce(p_method, ''));
  v_inserted int;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'Start a demo student session before checking in.'); end if;
  if v_method not in ('QR_CAMERA','QR_LINK','QR_DEMO','MANUAL') then return private.fail('BAD_METHOD', 'Unknown check-in method.'); end if;
  if p_request_id is null or char_length(p_request_id) not between 8 and 100 then return private.fail('NO_REQUEST_ID', 'Missing request identifier.'); end if;
  perform public.process_due();
  v_now := private.app_now();
  select * into d from public.demo_settings where id = 1;
  if d.outage then return private.fail('OUTAGE', 'The service is unavailable (simulated outage). No check-in was recorded and nothing changed; please use the desk route.'); end if;

  insert into private.used_requests(request_id, user_id) values (p_request_id, v_uid) on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    perform private.log('CHECKIN_REPLAY_REJECTED', jsonb_build_object('requestId', p_request_id));
    return private.fail('REPLAYED_REQUEST', 'This check-in request was already used. Replayed requests are rejected.');
  end if;

  if v_method = 'MANUAL' then
    select * into s from public.seats where id = upper(trim(coalesce(p_seat_number, ''))) and phase = 'PHASE_1';
    if not found then return private.fail('UNKNOWN_SEAT', format('"%s" is not a Phase 1 seat number.', coalesce(nullif(trim(p_seat_number), ''), '(empty)'))); end if;
  elsif trim(coalesce(p_token, '')) = 'qaklshared2026demo' then
    -- A SINGLE reusable QR for SUPERVISED ACADEMIC DEMO only.
    -- It does not attest to physical location or identify a particular chair.
    -- Still enforce owner/delegate, active HELD booking, start/grace timing and replay controls.
    mine := private.my_active_booking(v_uid);
    if mine.id is null or mine.state not in ('HELD','CHECKED_IN') then
      return private.fail('DEMO_BOOKING_REQUIRED', 'Reserve a seat before scanning the shared demo QR. Walk-in check-in requires a seat-specific QR.');
    end if;
    select * into s from public.seats where id = mine.seat_id and phase = 'PHASE_1';
    if not found then
      return private.fail('UNKNOWN_SEAT', 'This booking is not for a Phase 1 pilot seat.');
    end if;
  else
    select se.* into s from private.seat_tokens t join public.seats se on se.id = t.seat_id where t.token = trim(coalesce(p_token, ''));
    if not found then
      perform private.log('CHECKIN_INVALID_TOKEN', jsonb_build_object('method', v_method));
      return private.fail('INVALID_TOKEN', 'This QR code is not a recognised seat label for the Phase 1 pilot.');
    end if;
  end if;

  select * into p from private.require_profile(v_uid);
  if p.id is null then return private.fail('NO_SESSION', 'Start a demo student session before checking in.'); end if;

  mine := private.my_active_booking(v_uid);
  if mine.id is not null then
    select * into mine from public.bookings where id = mine.id for update;
  end if;

  if mine.state = 'CHECKED_IN' then
    if mine.seat_id = s.id then
      return private.fail('ALREADY_CHECKED_IN', format('You are already checked in at %s.', s.id), jsonb_build_object('bookingId', mine.id));
    end if;
    return private.fail('IN_ANOTHER_SESSION', format('You are checked in at %s. Check out there first.', mine.seat_id));
  end if;

  if mine.state = 'HELD' then
    if mine.seat_id <> s.id then
      update public.bookings set flags = flags || jsonb_build_array(jsonb_build_object('type', 'WRONG_SEAT_SCAN', 'at', private.ms(v_now), 'scannedSeatId', s.id, 'method', v_method))
        where id = mine.id;
      perform private.log('CHECKIN_WRONG_SEAT', jsonb_build_object('bookingId', mine.id, 'heldSeat', mine.seat_id, 'scannedSeat', s.id));
      return private.fail('WRONG_SEAT', format('Wrong seat. Your booking %s is for %s, but you scanned %s. Your hold is unchanged.', mine.id, mine.seat_id, s.id),
        jsonb_build_object('bookingId', mine.id));
    end if;
    if v_now < mine.start_at - private.param('early_checkin') then
      return private.fail('TOO_EARLY', format('Check-in opens at %s (your reserved start time).', private.fmt_time(mine.start_at)), jsonb_build_object('bookingId', mine.id));
    end if;
    if v_now >= mine.grace_deadline then  -- normally already EXPIRED by process_due
      return private.fail('GRACE_EXPIRED', format('The check-in deadline (%s) has passed. The booking expires.', private.fmt_time(mine.grace_deadline)), jsonb_build_object('bookingId', mine.id));
    end if;
    update public.bookings set state = 'CHECKED_IN', checked_in_at = v_now, checkin_method = v_method,
      session_end = least(v_now + private.param('max_session'), private.closing_at(v_now, d.calendar)),
      history = history || private.hist('HELD', 'CHECKED_IN', v_now, format('Valid on-site check-in (%s)', v_method))
      where id = mine.id returning * into b;
    perform private.log('CHECKED_IN', jsonb_build_object('bookingId', b.id, 'seatId', s.id, 'method', v_method, 'sharedDemoQr', (trim(coalesce(p_token, '')) = 'qaklshared2026demo')));
    return private.ok('CHECKED_IN', format('Checked in at %s.', s.id), jsonb_build_object('booking', private.booking_json(b)));
  end if;

  -- No active booking for this session. A booking that already expired cannot be revived.
  select * into b from public.bookings
   where seat_id = s.id and state = 'EXPIRED' and private.can_access(id, v_uid) and ended_at > v_now - interval '2 hours'
   order by ended_at desc limit 1;
  if b.id is not null then
    return private.fail('GRACE_EXPIRED', format('Booking %s expired at %s without check-in. It cannot be checked in, and %s stays UNKNOWN until verified.', b.id, private.fmt_time(b.grace_deadline), s.id),
      jsonb_build_object('bookingId', b.id));
  end if;

  select * into other from public.bookings where seat_id = s.id and state in ('HELD','CHECKED_IN') for update;
  if other.id is not null then
    update public.bookings set flags = flags || jsonb_build_array(jsonb_build_object('type', 'SCAN_BY_OTHER_SESSION', 'at', private.ms(v_now), 'method', v_method))
      where id = other.id;
    perform private.log('CHECKIN_WRONG_USER', jsonb_build_object('bookingId', other.id, 'seatId', s.id));
    return private.fail('WRONG_USER', format('%s is %s under another booking. Check-in refused.', s.id, case when other.state = 'HELD' then 'held' else 'in use' end));
  end if;
  if v_method = 'MANUAL' then
    return private.fail('MANUAL_NEEDS_BOOKING', 'Seat-number entry is only a fallback for your own held booking. For walk-in check-in, scan the seat QR.');
  end if;
  if not private.is_open(v_now, d.calendar) then return private.fail('CLOSED', 'The library is closed now.'); end if;
  select * into ss from public.seat_status where seat_id = s.id for update;
  select * into e from private.effective_status(s.id, v_now);
  if not e.offerable then
    return private.fail('NOT_AVAILABLE', format('Walk-in check-in refused: %s is %s%s.', s.id, e.status, coalesce(' – ' || e.reason, '')),
      jsonb_build_object('alternatives', to_jsonb(private.alternatives(s.seat_type, v_now, s.id, false))));
  end if;
  v_id := 'BK-' || lpad(nextval('public.booking_no')::text, 4, '0');
  begin
    insert into public.bookings(id, seat_id, area_id, seat_type, owner_id, student_label, kind, state, created_at, start_at,
                                checked_in_at, session_end, checkin_method, history)
    values (v_id, s.id, s.area_id, s.seat_type, v_uid, p.demo_label, 'WALK_IN', 'CHECKED_IN', v_now, v_now,
            v_now, least(v_now + private.param('max_session'), private.closing_at(v_now, d.calendar)), v_method,
            private.hist(null, 'REQUESTED', v_now, 'Walk-in scan at seat') || private.hist('REQUESTED', 'CHECKED_IN', v_now, 'Walk-in check-in (no advance hold)'))
    returning * into b;
  exception when unique_violation then
    return private.fail('WRONG_USER', format('%s was just claimed by another request. Check-in refused.', s.id));
  end;
  insert into public.booking_access(booking_id, user_id, role) values (v_id, v_uid, 'OWNER');
  perform private.log('WALK_IN_CHECKED_IN', jsonb_build_object('bookingId', v_id, 'seatId', s.id));
  return private.ok('WALK_IN_CHECKED_IN', format('Walk-in check-in at %s.', s.id), jsonb_build_object('booking', private.booking_json(b)));
end $$;

COMMIT;

-- The last query must display true. False means the function is not activated.
SELECT (position('qaklshared2026demo' in pg_get_functiondef(
  'public.check_in(text,text,text,text)'::regprocedure
)) > 0) AS shared_qr_active;
