-- =====================================================================================
-- Migration 2/4: server-side operations.
-- Every state change happens here, inside one transaction, with row locks and the unique
-- indexes from migration 1 as the final guard. Functions return jsonb
--   { ok, code, message, ... }  mirroring the codes of the local demo engine.
-- Time: private.app_now() = now() + demo clock offset (offset is 0 unless the Demo Toolkit
-- is opened by the project owner). Security tokens (handoff expiry, rate limits) use real now().
-- =====================================================================================

-- ---------- parameters (report-proposed values and labelled demo assumptions) ----------
create or replace function private.param(p_key text) returns interval
language sql immutable set search_path = '' as $$
  select case p_key
    when 'arrival_grace'   then interval '15 minutes'  -- REPORT_PROPOSED (T03)
    when 'max_session'     then interval '3 hours'     -- REPORT_PROPOSED
    when 'freshness_limit' then interval '20 minutes'  -- DEMO_ASSUMPTION
    when 'booking_horizon' then interval '60 minutes'  -- DEMO_ASSUMPTION
    when 'handoff_ttl'     then interval '5 minutes'   -- DEMO_ASSUMPTION (handoff QR lifetime)
    when 'early_checkin'   then interval '0 minutes'   -- DEMO_ASSUMPTION
  end;
$$;

create or replace function private.app_now() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select now() + make_interval(secs => coalesce((select clock_offset_ms from public.demo_settings where id = 1), 0) / 1000.0);
$$;

create or replace function private.ms(p timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select (extract(epoch from p) * 1000)::bigint $$;

create or replace function private.from_ms(p bigint) returns timestamptz
language sql immutable set search_path = '' as $$ select to_timestamp(p / 1000.0) $$;

create or replace function private.ok(p_code text, p_message text, p_extra jsonb default '{}'::jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('ok', true, 'code', p_code, 'message', p_message) || coalesce(p_extra, '{}'::jsonb);
$$;
create or replace function private.fail(p_code text, p_message text, p_extra jsonb default '{}'::jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('ok', false, 'code', p_code, 'message', p_message) || coalesce(p_extra, '{}'::jsonb);
$$;

-- ---------- library hours (WIB, weekdays only; Table 4.7 C4, Table 6.10) ----------
create or replace function private.close_minutes(p_calendar text) returns int
language sql immutable set search_path = '' as $$
  select case when p_calendar = 'break' then 16*60+30 else 20*60+30 end;
$$;

create or replace function private.is_open(p_at timestamptz, p_calendar text) returns boolean
language sql immutable set search_path = '' as $$
  with l as (select p_at at time zone 'Asia/Jakarta' as t)
  select extract(isodow from t) between 1 and 5
     and (extract(hour from t) * 60 + extract(minute from t)) >= 8*60
     and (extract(hour from t) * 60 + extract(minute from t)) < private.close_minutes(p_calendar)
  from l;
$$;

create or replace function private.closing_at(p_at timestamptz, p_calendar text) returns timestamptz
language sql immutable set search_path = '' as $$
  select (date_trunc('day', p_at at time zone 'Asia/Jakarta')
          + make_interval(mins => private.close_minutes(p_calendar))) at time zone 'Asia/Jakarta';
$$;

create or replace function private.fmt_time(p_at timestamptz) returns text
language sql immutable set search_path = '' as $$ select to_char(p_at at time zone 'Asia/Jakarta', 'HH24:MI') $$;

-- ---------- audit ----------
create or replace function private.log(p_type text, p_detail jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into private.audit(at, actor, type, detail) values (private.app_now(), auth.uid(), p_type, coalesce(p_detail, '{}'::jsonb));
$$;

-- ---------- booking state machine, enforced by trigger (Table 6.1) ----------
create or replace function private.allowed_transition(p_from text, p_to text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_from
    when 'REQUESTED'  then p_to in ('HELD','CHECKED_IN','CANCELLED')
    when 'HELD'       then p_to in ('CHECKED_IN','EXPIRED','CANCELLED','DISPUTED')
    when 'CHECKED_IN' then p_to in ('CHECKED_OUT','DISPUTED')
    else false
  end;
$$;

create or replace function private.bookings_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.state is distinct from old.state and not private.allowed_transition(old.state, new.state) then
      raise exception 'Illegal booking transition % -> % for %', old.state, new.state, old.id using errcode = 'P0001';
    end if;
    if new.owner_id <> old.owner_id or new.seat_id <> old.seat_id then
      raise exception 'Booking owner and seat are immutable' using errcode = 'P0001';
    end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger bookings_guard before update on public.bookings for each row execute function private.bookings_guard();

-- Keep the anonymous claim summary on seat_status in step with the seat's active booking.
create or replace function private.sync_claim(p_seat text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  select * into b from public.bookings where seat_id = p_seat and state in ('HELD','CHECKED_IN') limit 1;
  update public.seat_status set
    claim_state = b.state, claim_kind = b.kind, claim_created_at = b.created_at, claim_start_at = b.start_at,
    claim_grace_deadline = b.grace_deadline, claim_checked_in_at = b.checked_in_at,
    claim_session_end = b.session_end, updated_at = now()
  where seat_id = p_seat;
end $$;

create or replace function private.bookings_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.sync_claim(new.seat_id);
  return null;
end $$;
create trigger bookings_after after insert or update on public.bookings for each row execute function private.bookings_after();

create or replace function private.hist(p_from text, p_to text, p_at timestamptz, p_note text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_array(jsonb_build_object('from', p_from, 'to', p_to, 'at', private.ms(p_at), 'note', p_note));
$$;

create or replace function private.set_seat_unknown(p_seat text, p_at timestamptz, p_evidence text, p_reason text, p_incident text default null)
returns void language sql security definer set search_path = '' as $$
  update public.seat_status
     set status = 'UNKNOWN', verified_at = p_at, evidence = p_evidence, reason = p_reason,
         incident_id = coalesce(p_incident, incident_id), updated_at = now()
   where seat_id = p_seat;
$$;

-- ---------- effective physical status (fail-closed; mirrors src/domain/seatStatus.js) ----------
create or replace function private.effective_status(p_seat text, p_now timestamptz)
returns table(status text, reason text, offerable boolean)
language plpgsql stable security definer set search_path = '' as $$
declare s public.seats; ss public.seat_status; d public.demo_settings; st text; rsn text;
begin
  select * into s from public.seats where id = p_seat;
  if not found then return; end if;
  select * into d from public.demo_settings where id = 1;
  select * into ss from public.seat_status where seat_id = p_seat;
  if s.phase <> 'PHASE_1' then st := 'UNKNOWN'; rsn := 'Outside the Phase 1 pilot.';
  elsif ss.claim_state = 'HELD' then st := 'HELD';
  elsif ss.claim_state = 'CHECKED_IN' then
    if p_now >= ss.claim_session_end then st := 'UNKNOWN'; rsn := 'Session time ended without checkout. Physical state unverified; not offered.';
    else st := 'OCCUPIED'; end if;
  elsif ss.verified_at is null then st := 'UNKNOWN'; rsn := coalesce(ss.reason, 'No verification recorded yet.');
  elsif ss.status = 'UNKNOWN' then st := 'UNKNOWN'; rsn := ss.reason;
  elsif not private.is_open(p_now, d.calendar) then st := 'UNKNOWN'; rsn := 'The library is closed. All statuses reset to UNKNOWN until the next opening check.';
  elsif d.outage then st := 'UNKNOWN'; rsn := 'Simulated service outage.';
  elsif p_now - ss.verified_at > private.param('freshness_limit') then st := 'UNKNOWN'; rsn := 'Last verification is older than the freshness limit, so the status is treated as UNKNOWN.';
  else st := ss.status; end if;
  status := st; reason := rsn;
  offerable := st = 'AVAILABLE' and not exists (
    select 1 from public.incidents i where i.seat_id = p_seat and i.status = 'PENDING_STAFF_VERIFICATION');
  return next;
end $$;

create or replace function private.held_advance_count(p_area text, p_now timestamptz) returns int
language sql stable security definer set search_path = '' as $$
  -- A HELD advance booking counts toward the cap until it is processed; fail-closed.
  select count(*)::int from public.bookings where area_id = p_area and kind = 'ADVANCE' and state = 'HELD';
$$;

create or replace function private.alternatives(p_type text, p_now timestamptz, p_exclude text, p_respect_cap boolean, p_limit int default 6)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare r record; out text[] := '{}';
begin
  for r in select s.id, s.area_id, a.hold_cap from public.seats s join public.areas a on a.id = s.area_id
           where s.phase = 'PHASE_1' and s.seat_type = p_type and s.id <> coalesce(p_exclude, '') order by s.id loop
    if (select e.offerable from private.effective_status(r.id, p_now) e)
       and (not p_respect_cap or private.held_advance_count(r.area_id, p_now) < r.hold_cap) then
      out := out || r.id;
      exit when cardinality(out) >= p_limit;
    end if;
  end loop;
  return out;
end $$;

create or replace function private.walkin_available(p_area text, p_now timestamptz)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.id order by s.id), '{}') from public.seats s
  where s.area_id = p_area and s.phase = 'PHASE_1' and (select e.offerable from private.effective_status(s.id, p_now) e);
$$;

-- Bookings the caller may act on (owner or unrevoked delegate).
create or replace function private.my_active_booking(p_uid uuid) returns public.bookings
language sql stable security definer set search_path = '' as $$
  select b.* from public.bookings b join public.booking_access a on a.booking_id = b.id
  where a.user_id = p_uid and a.revoked_at is null and b.state in ('HELD','CHECKED_IN')
  order by b.created_at desc limit 1;
$$;

create or replace function private.can_access(p_booking text, p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.booking_access where booking_id = p_booking and user_id = p_uid and revoked_at is null);
$$;

create or replace function private.booking_json(b public.bookings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'seatId', b.seat_id, 'areaId', b.area_id, 'seatType', b.seat_type,
    'ownerId', b.owner_id, 'studentLabel', b.student_label, 'kind', b.kind, 'state', b.state,
    'createdAt', private.ms(b.created_at), 'startAt', private.ms(b.start_at),
    'graceDeadline', private.ms(b.grace_deadline), 'checkedInAt', private.ms(b.checked_in_at),
    'sessionEnd', private.ms(b.session_end), 'endedAt', private.ms(b.ended_at),
    'checkinMethod', b.checkin_method, 'flags', b.flags, 'renewal', b.renewal, 'history', b.history,
    'role', (select a.role from public.booking_access a where a.booking_id = b.id and a.user_id = auth.uid() and a.revoked_at is null),
    'devices', (select count(*) from public.booking_access a where a.booking_id = b.id and a.revoked_at is null));
$$;

create or replace function private.rate_ok(p_uid uuid, p_kind text, p_max int, p_window interval) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.rate_events where at < now() - interval '1 day';
  if (select count(*) from private.rate_events where user_id = p_uid and kind = p_kind and at > now() - p_window) >= p_max then
    return false;
  end if;
  insert into private.rate_events(user_id, kind) values (p_uid, p_kind);
  return true;
end $$;

-- ---------- time-driven processing (expiry, closing). Never asserts AVAILABLE. ----------
create or replace function public.process_due() returns int
language plpgsql security definer set search_path = '' as $$
declare v_now timestamptz := private.app_now(); d public.demo_settings; r record; n int := 0;
begin
  select * into d from public.demo_settings where id = 1;
  -- skip locked: never wait on a row another operation is changing (avoids deadlocks).
  for r in select b.id, b.seat_id, b.state, b.grace_deadline, b.created_at from public.bookings b
           join public.seat_status s on s.seat_id = b.seat_id
           where b.state in ('HELD','CHECKED_IN')
             and ((b.state = 'HELD' and b.grace_deadline <= v_now) or v_now >= private.closing_at(b.created_at, d.calendar))
           order by b.id for update of b, s skip locked loop
    if v_now >= private.closing_at(r.created_at, d.calendar) then
      if r.state = 'HELD' then
        update public.bookings set state = 'CANCELLED', ended_at = v_now,
          history = history || private.hist('HELD','CANCELLED', v_now, 'HELD claims cancelled at closing (Table 6.10)') where id = r.id;
      else
        update public.bookings set state = 'CHECKED_OUT', ended_at = v_now,
          history = history || private.hist('CHECKED_IN','CHECKED_OUT', v_now, 'Session closed at library closing (Table 6.10)') where id = r.id;
      end if;
      perform private.set_seat_unknown(r.seat_id, v_now, 'CLOSING_RESET', 'Reset at closing time.');
      perform private.log('CLOSING_RESET', jsonb_build_object('bookingId', r.id, 'seatId', r.seat_id));
    else
      update public.bookings set state = 'EXPIRED', ended_at = v_now,
        history = history || private.hist('HELD','EXPIRED', v_now, 'No check-in within the arrival grace') where id = r.id;
      perform private.set_seat_unknown(r.seat_id, v_now, 'BOOKING_EXPIRED_UNVERIFIED',
        'The hold expired without check-in. Expiry does not prove the seat is empty; not offered until verified.');
      perform private.log('BOOKING_EXPIRED', jsonb_build_object('bookingId', r.id, 'seatId', r.seat_id));
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- demo session (anonymous auth user → profile) ----------
create or replace function public.start_demo_session(p_label text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_label text := left(trim(coalesce(p_label, '')), 40);
begin
  if v_uid is null then return private.fail('NO_AUTH', 'No anonymous demo session. Reload the page and try again.'); end if;
  if v_label = '' then v_label := 'Demo Student'; end if;
  insert into public.profiles(id, demo_label) values (v_uid, v_label)
    on conflict (id) do update set demo_label = excluded.demo_label;
  return private.ok('SESSION_READY', 'Demo session ready.', jsonb_build_object('userId', v_uid, 'label', v_label));
end $$;

create or replace function private.require_profile(p_uid uuid) returns public.profiles
language sql security definer set search_path = '' as $$
  select * from public.profiles where id = p_uid for update;  -- also serialises one session's operations
$$;

-- ---------- reserve (S2; Table 6.1; T01, T02, T05, T06, T14) ----------
create or replace function public.reserve_seat(p_seat_id text, p_start_ms bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_now timestamptz; v_start timestamptz; d public.demo_settings;
  s public.seats; a public.areas; ss public.seat_status; p public.profiles; mine public.bookings;
  e record; v_held int; v_id text; b public.bookings;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'Start a demo student session before reserving.'); end if;
  perform public.process_due();
  v_now := private.app_now();
  select * into d from public.demo_settings where id = 1;
  if d.outage then return private.fail('OUTAGE', 'The service is unavailable (simulated outage). No reservation was made; please use the desk route.'); end if;
  select * into p from private.require_profile(v_uid);
  if p.id is null then return private.fail('NO_SESSION', 'Start a demo student session before reserving.'); end if;
  select * into s from public.seats where id = upper(trim(p_seat_id));
  if not found then return private.fail('UNKNOWN_SEAT', format('Seat %s is not in the registry.', p_seat_id)); end if;
  if s.phase <> 'PHASE_1' then
    return private.fail('NOT_IN_PILOT', case when s.phase = 'EXCLUDED' then format('%s is a service computer and is not a student seat.', s.id)
      else format('%s is in a Phase 2 area. Phase 2 positions are status display and walk-in only; QR advance holds are not available.', s.id) end);
  end if;
  if not private.is_open(v_now, d.calendar) then return private.fail('CLOSED', 'The library is closed now, so no hold can be placed.'); end if;
  v_start := coalesce(private.from_ms(p_start_ms), v_now);
  if v_start < v_now - interval '1 minute' or v_start > v_now + private.param('booking_horizon')
     or v_start >= private.closing_at(v_now, d.calendar) then
    return private.fail('START_OUT_OF_RANGE', 'Choose a start time between now and the booking horizon, before closing time.');
  end if;
  if v_start < v_now then v_start := v_now; end if;

  mine := private.my_active_booking(v_uid);
  if mine.id is not null then
    return private.fail('SESSION_HAS_ACTIVE_BOOKING', format('You already have an active booking (%s, %s). One active booking per student session.', mine.id, mine.seat_id),
      jsonb_build_object('existingBookingId', mine.id));
  end if;

  -- Lock order: area (hold cap) → seat. Concurrent reservations in one area are serialised here.
  select * into a from public.areas where id = s.area_id for update;
  select * into ss from public.seat_status where seat_id = s.id for update;

  if ss.claim_state is not null then
    perform private.log('RESERVE_REFUSED_CONFLICT', jsonb_build_object('seatId', s.id));
    return private.fail('SEAT_ALREADY_HELD', format('%s already has an active booking. No duplicate hold is created.', s.id),
      jsonb_build_object('alternatives', to_jsonb(private.alternatives(s.seat_type, v_now, s.id, true))));
  end if;
  select * into e from private.effective_status(s.id, v_now);
  if not e.offerable then
    return private.fail('NOT_AVAILABLE', format('%s cannot be reserved: status is %s%s.', s.id, e.status, coalesce(' – ' || e.reason, '')),
      jsonb_build_object('alternatives', to_jsonb(private.alternatives(s.seat_type, v_now, s.id, true))));
  end if;
  v_held := private.held_advance_count(a.id, v_now);
  if v_held >= a.hold_cap then
    perform private.log('RESERVE_REFUSED_CAP', jsonb_build_object('seatId', s.id, 'areaId', a.id, 'held', v_held));
    return private.fail('CAP_REACHED', format('The advance-hold cap for %s is reached (%s of %s). The remaining positions are kept for walk-in check-in on arrival.', a.id, v_held, a.hold_cap),
      jsonb_build_object('walkInAlternatives', to_jsonb((private.walkin_available(a.id, v_now))[1:6]),
                         'walkInCount', cardinality(private.walkin_available(a.id, v_now))));
  end if;

  v_id := 'BK-' || lpad(nextval('public.booking_no')::text, 4, '0');
  begin
    insert into public.bookings(id, seat_id, area_id, seat_type, owner_id, student_label, kind, state,
                                created_at, start_at, grace_deadline, history)
    values (v_id, s.id, s.area_id, s.seat_type, v_uid, p.demo_label, 'ADVANCE', 'HELD',
            v_now, v_start, v_start + private.param('arrival_grace'),
            private.hist(null, 'REQUESTED', v_now, 'Reservation requested')
            || private.hist('REQUESTED', 'HELD', v_now, 'Seat eligible, recently verified, within area cap'))
    returning * into b;
  exception when unique_violation then
    return private.fail('SEAT_ALREADY_HELD', format('%s was just claimed by another request. No duplicate hold is created.', s.id));
  end;
  insert into public.booking_access(booking_id, user_id, role) values (v_id, v_uid, 'OWNER');
  perform private.log('BOOKING_HELD', jsonb_build_object('bookingId', v_id, 'seatId', s.id, 'areaId', a.id));
  return private.ok('HELD', format('%s is held for you. Booking %s.', s.id, v_id), jsonb_build_object('booking', private.booking_json(b)));
end $$;

-- ---------- cancel ----------
create or replace function public.cancel_booking(p_booking_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_now timestamptz; b public.bookings;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'No demo session.'); end if;
  perform public.process_due();
  v_now := private.app_now();
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or not private.can_access(b.id, v_uid) then return private.fail('NOT_FOUND', 'Booking not found for this demo session.'); end if;
  if b.state <> 'HELD' then return private.fail('NOT_HELD', format('Only a HELD booking can be cancelled (this one is %s).', b.state)); end if;
  if (select outage from public.demo_settings where id = 1) then return private.fail('OUTAGE', 'The service is unavailable (simulated outage). Nothing was changed.'); end if;
  update public.bookings set state = 'CANCELLED', ended_at = v_now,
    history = history || private.hist('HELD', 'CANCELLED', v_now, 'Cancelled by student') where id = b.id returning * into b;
  perform private.set_seat_unknown(b.seat_id, v_now, 'HOLD_CANCELLED_UNVERIFIED', 'The hold was cancelled. The seat is not offered again until its physical state is verified.');
  perform private.log('BOOKING_CANCELLED', jsonb_build_object('bookingId', b.id, 'seatId', b.seat_id));
  return private.ok('CANCELLED', format('Booking %s was cancelled.', b.id), jsonb_build_object('booking', private.booking_json(b)));
end $$;

-- ---------- seat QR check-in (S3; Table 6.1; T03, T04, T07, T13, T17) ----------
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
    perform private.log('CHECKED_IN', jsonb_build_object('bookingId', b.id, 'seatId', s.id, 'method', v_method));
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

-- ---------- checkout / renewal ----------
create or replace function public.check_out(p_booking_id text, p_method text default 'SESSION_CONTROL') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_now timestamptz; b public.bookings;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'No demo session.'); end if;
  perform public.process_due();
  v_now := private.app_now();
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or not private.can_access(b.id, v_uid) then return private.fail('NOT_FOUND', 'Booking not found for this demo session.'); end if;
  if b.state <> 'CHECKED_IN' then return private.fail('NOT_CHECKED_IN', format('Only a checked-in booking can be checked out (this one is %s).', b.state)); end if;
  if (select outage from public.demo_settings where id = 1) then return private.fail('OUTAGE', 'The service is unavailable (simulated outage). Your session is unchanged; please check out at the desk.'); end if;
  update public.bookings set state = 'CHECKED_OUT', ended_at = v_now,
    history = history || private.hist('CHECKED_IN', 'CHECKED_OUT', v_now, format('Checked out (%s)', left(coalesce(p_method, 'SESSION_CONTROL'), 40)))
    where id = b.id returning * into b;
  perform private.set_seat_unknown(b.seat_id, v_now, 'CHECKOUT_AWAITING_VERIFICATION', 'Checked out. Checkout does not prove the seat is empty; it stays UNKNOWN until verified.');
  perform private.log('CHECKED_OUT', jsonb_build_object('bookingId', b.id, 'seatId', b.seat_id));
  return private.ok('CHECKED_OUT', format('Checked out of %s.', b.seat_id), jsonb_build_object('booking', private.booking_json(b)));
end $$;

create or replace function public.request_renewal(p_booking_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_now timestamptz; b public.bookings;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'No demo session.'); end if;
  perform public.process_due();
  v_now := private.app_now();
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or not private.can_access(b.id, v_uid) then return private.fail('NOT_FOUND', 'Booking not found for this demo session.'); end if;
  if b.state <> 'CHECKED_IN' then return private.fail('NOT_CHECKED_IN', 'Renewal can only be requested during an active session.'); end if;
  if b.renewal->>'status' = 'PENDING_AUTHORIZATION' then return private.fail('ALREADY_PENDING', 'A renewal request is already pending.'); end if;
  update public.bookings set renewal = jsonb_build_object('status', 'PENDING_AUTHORIZATION', 'requestedAt', private.ms(v_now))
    where id = b.id returning * into b;
  perform private.log('RENEWAL_REQUESTED', jsonb_build_object('bookingId', b.id));
  return private.ok('RENEWAL_PENDING', 'Renewal request recorded as PENDING. Your session end time has not changed.', jsonb_build_object('booking', private.booking_json(b)));
end $$;

-- ---------- report a problem (S4; T12) ----------
create or replace function public.report_problem(p_seat_id text, p_reason text, p_note text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_now timestamptz; s public.seats; p public.profiles; r public.report_reasons;
        mine public.bookings; v_inc text; v_disputed text; v_linked text;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'Choose a demo student session before reporting.'); end if;
  perform public.process_due();
  v_now := private.app_now();
  select * into p from private.require_profile(v_uid);
  if p.id is null then return private.fail('NO_SESSION', 'Choose a demo student session before reporting.'); end if;
  select * into s from public.seats where id = upper(trim(coalesce(p_seat_id, ''))) and phase = 'PHASE_1';
  if not found then return private.fail('UNKNOWN_SEAT', 'Reports in this prototype cover Phase 1 seats only.'); end if;
  select * into r from public.report_reasons where code = p_reason;
  if not found then return private.fail('NO_REASON', 'Select a reason.'); end if;
  if not private.rate_ok(v_uid, 'report', 10, interval '10 minutes') then
    return private.fail('RATE_LIMITED', 'Too many reports from this demo session. Please wait a few minutes or use the desk route.');
  end if;

  perform 1 from public.seat_status where seat_id = s.id for update;
  v_inc := 'INC-' || lpad(nextval('public.incident_no')::text, 4, '0');
  mine := private.my_active_booking(v_uid);
  if mine.id is not null and mine.seat_id = s.id then
    v_linked := mine.id;
    if r.disputes then
      update public.bookings set state = 'DISPUTED', ended_at = v_now,
        history = history || private.hist(mine.state, 'DISPUTED', v_now, format('Student report %s: %s', v_inc, r.code)) where id = mine.id;
      v_disputed := mine.id;
    end if;
  end if;
  insert into public.incidents(id, seat_id, area_id, reason, note, created_at, reporter_id, booking_id)
  values (v_inc, s.id, s.area_id, r.code, left(coalesce(p_note, ''), 280), v_now, v_uid, v_linked);
  perform private.set_seat_unknown(s.id, v_now, 'STUDENT_REPORT_PENDING', format('Problem reported (%s). Not offered until staff verify it.', v_inc), v_inc);
  perform private.log('INCIDENT_OPENED', jsonb_build_object('incidentId', v_inc, 'seatId', s.id, 'reason', r.code, 'disputedBookingId', v_disputed));
  return private.ok('INCIDENT_PENDING', format('Report %s sent. %s is now UNKNOWN and will not be offered. Pending staff verification.', v_inc, s.id),
    jsonb_build_object('incidentId', v_inc, 'disputedBookingId', v_disputed,
                       'alternatives', to_jsonb(private.alternatives(s.seat_type, v_now, s.id, true))));
end $$;

-- ---------- booking handoff QR (device transfer; NOT a check-in) ----------
create or replace function public.create_handoff(p_booking_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); b public.bookings; v_raw text; v_exp timestamptz;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'No demo session.'); end if;
  perform public.process_due();
  select * into b from public.bookings where id = p_booking_id for update;
  if not found or not exists (select 1 from public.booking_access where booking_id = b.id and user_id = v_uid and role = 'OWNER' and revoked_at is null) then
    return private.fail('NOT_OWNER', 'Only the device session that made this booking can create a handoff code.');
  end if;
  if b.state not in ('HELD','CHECKED_IN') then return private.fail('BOOKING_NOT_ACTIVE', format('Booking %s is %s; there is nothing to open on another device.', b.id, b.state)); end if;
  if not private.rate_ok(v_uid, 'handoff_create', 10, interval '10 minutes') then
    return private.fail('RATE_LIMITED', 'Too many handoff codes requested. Please wait a few minutes.');
  end if;
  -- Only one live code per booking: older unused codes are superseded.
  update private.handoff_tokens set consumed_at = now(), consumed_by = null
   where booking_id = b.id and consumed_at is null;
  -- 2 × UUIDv4 random parts ≈ 244 bits of entropy; only its SHA-256 is stored.
  v_raw := 'h' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_exp := now() + private.param('handoff_ttl');
  insert into private.handoff_tokens(token_hash, booking_id, created_by, created_at, expires_at)
  values (sha256(convert_to(v_raw, 'UTF8')), b.id, v_uid, now(), v_exp);
  perform private.log('HANDOFF_CREATED', jsonb_build_object('bookingId', b.id));
  return private.ok('HANDOFF_CREATED', 'Handoff code created. It works once and expires in 5 minutes.',
    jsonb_build_object('token', v_raw, 'expiresAt', private.ms(v_exp), 'serverNow', private.ms(now()), 'bookingId', b.id));
end $$;

create or replace function public.redeem_handoff(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); h private.handoff_tokens; b public.bookings; owner_label text; mine public.bookings; v_devices int;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'No demo session on this device.'); end if;
  if not private.rate_ok(v_uid, 'handoff_redeem', 20, interval '10 minutes') then
    return private.fail('RATE_LIMITED', 'Too many handoff attempts from this device. Please wait a few minutes.');
  end if;
  perform public.process_due();
  select * into h from private.handoff_tokens
   where token_hash = sha256(convert_to(trim(coalesce(p_token, '')), 'UTF8')) for update;
  if not found then
    perform private.log('HANDOFF_INVALID', '{}'::jsonb);
    return private.fail('HANDOFF_INVALID', 'This handoff code is not valid.');
  end if;
  if h.consumed_at is not null then
    perform private.log('HANDOFF_REPLAY_REJECTED', jsonb_build_object('bookingId', h.booking_id));
    return private.fail('HANDOFF_CONSUMED', 'This handoff code was already used or replaced by a newer one. Ask the booking device for a new code.');
  end if;
  if now() >= h.expires_at then
    perform private.log('HANDOFF_EXPIRED', jsonb_build_object('bookingId', h.booking_id));
    return private.fail('HANDOFF_EXPIRED', 'This handoff code has expired. Ask the booking device for a new code.');
  end if;
  select * into b from public.bookings where id = h.booking_id for update;
  if b.state not in ('HELD','CHECKED_IN') then
    return private.fail('BOOKING_NOT_ACTIVE', format('Booking %s is %s and can no longer be opened on another device.', b.id, b.state));
  end if;
  if private.can_access(b.id, v_uid) then
    return private.ok('ALREADY_AUTHORIZED', format('This device already has access to booking %s.', b.id), jsonb_build_object('booking', private.booking_json(b)));
  end if;
  -- Ensure a demo profile exists for the receiving device; inherit the label for clarity.
  select demo_label into owner_label from public.profiles where id = b.owner_id;
  insert into public.profiles(id, demo_label) values (v_uid, left(coalesce(owner_label, 'Demo Student') || ' (linked device)', 40))
    on conflict (id) do nothing;
  perform 1 from private.require_profile(v_uid);
  mine := private.my_active_booking(v_uid);
  if mine.id is not null then
    return private.fail('CONFLICTING_ACTIVE_BOOKING', format('This device already has active booking %s. Finish or cancel it before opening another booking here.', mine.id));
  end if;
  select count(*) into v_devices from public.booking_access where booking_id = b.id and role = 'DELEGATE' and revoked_at is null;
  if v_devices >= 3 then return private.fail('TOO_MANY_DEVICES', 'This booking is already open on the maximum number of linked devices (3).'); end if;
  insert into public.booking_access(booking_id, user_id, role) values (b.id, v_uid, 'DELEGATE')
    on conflict (booking_id, user_id) do update set revoked_at = null, granted_at = now(), role = 'DELEGATE';
  update private.handoff_tokens set consumed_at = now(), consumed_by = v_uid where token_hash = h.token_hash;
  perform private.log('HANDOFF_REDEEMED', jsonb_build_object('bookingId', b.id));
  -- Deliberately no change to booking state: a handoff is NEVER a physical check-in.
  return private.ok('HANDOFF_REDEEMED', format('Booking %s is now open on this device. You still need to scan the seat QR at %s to check in.', b.id, b.seat_id),
    jsonb_build_object('booking', private.booking_json(b)));
end $$;

create or replace function public.revoke_device(p_booking_id text, p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); n int;
begin
  if not exists (select 1 from public.booking_access where booking_id = p_booking_id and user_id = v_uid and role = 'OWNER' and revoked_at is null) then
    return private.fail('NOT_OWNER', 'Only the booking device can remove linked devices.');
  end if;
  update public.booking_access set revoked_at = now() where booking_id = p_booking_id and user_id = p_user_id and role = 'DELEGATE' and revoked_at is null;
  get diagnostics n = row_count;
  update private.handoff_tokens set consumed_at = now() where booking_id = p_booking_id and consumed_at is null;
  perform private.log('DEVICE_REVOKED', jsonb_build_object('bookingId', p_booking_id, 'revoked', n));
  return private.ok('DEVICE_REVOKED', case when n > 0 then 'Linked device removed.' else 'No linked device to remove.' end);
end $$;

-- ---------- snapshot for the client (one consistent read + server time) ----------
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
                                   'toolkitOpen', d.toolkit_open, 'fixtureLoadedAt', private.ms(d.fixture_loaded_at)),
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
-- Incidents are listed for every seat (id, seat, reason, status; no reporter identity; the free-text note only
-- to its reporter) so every device suppresses reported seats consistently.

-- ---------- Demo Toolkit operations (simulated; labelled in the UI) ----------
create table if not exists private.fixture_status (seat_id text primary key references public.seats(id), status text not null);

create or replace function public.sim_verification_walk() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_now timestamptz; n int;
begin
  if v_uid is null then return private.fail('NO_SESSION', 'Start a demo session first.'); end if;
  if not private.rate_ok(v_uid, 'walk', 3, interval '1 minute') then return private.fail('RATE_LIMITED', 'Please wait a minute before another simulated walk.'); end if;
  v_now := private.app_now();
  -- Re-stamps ONLY simulated fixture records. Reports, expiries, cancellations and checkouts stay UNKNOWN.
  update public.seat_status ss set
    status = f.status,
    verified_at = case when f.status = 'UNKNOWN' then null else v_now end,
    evidence = case when f.status = 'UNKNOWN' then 'NOT_VERIFIED' else 'SIMULATED_FIXTURE' end,
    reason = case when f.status = 'UNKNOWN' then 'Not reached in the simulated walk' else null end,
    updated_at = now()
  from private.fixture_status f
  where f.seat_id = ss.seat_id and ss.evidence in ('SIMULATED_FIXTURE','NOT_VERIFIED');
  get diagnostics n = row_count;
  update public.demo_settings set fixture_loaded_at = v_now, updated_at = now() where id = 1;
  perform private.log('SIM_VERIFICATION_WALK', jsonb_build_object('refreshed', n));
  return private.ok('WALK_DONE', format('Simulated walk re-stamped %s fixture records.', n), jsonb_build_object('refreshed', n));
end $$;

create or replace function private.toolkit_guard() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then private.fail('NO_SESSION', 'Start a demo session first.')
              when not (select toolkit_open from public.demo_settings where id = 1)
              then private.fail('TOOLKIT_CLOSED', 'Shared demo controls are closed on this backend. The project owner can open them in the Supabase SQL editor (see docs/SUPABASE-SETUP.md).')
         end;
$$;

create or replace function public.set_demo_controls(p_clock_offset_ms bigint default null, p_calendar text default null, p_outage boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g jsonb := private.toolkit_guard();
begin
  if g is not null then return g; end if;
  if p_clock_offset_ms is not null and abs(p_clock_offset_ms) > 14 * 86400000 then return private.fail('BAD_VALUE', 'Clock offset is limited to ±14 days.'); end if;
  if p_calendar is not null and p_calendar not in ('term','break') then return private.fail('BAD_VALUE', 'Calendar must be term or break.'); end if;
  update public.demo_settings set
    clock_offset_ms = coalesce(p_clock_offset_ms, clock_offset_ms),
    calendar = coalesce(p_calendar, calendar),
    outage = coalesce(p_outage, outage), updated_at = now() where id = 1;
  perform private.log('SIM_CONTROLS', jsonb_build_object('clock', p_clock_offset_ms, 'calendar', p_calendar, 'outage', p_outage));
  perform public.process_due();
  return private.ok('CONTROLS_SET', 'Shared demo controls updated for every device.');
end $$;

create or replace function public.reset_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g jsonb := private.toolkit_guard(); v_now timestamptz;
begin
  if g is not null then return g; end if;
  update public.demo_settings set clock_offset_ms = 0, calendar = 'term', outage = false, updated_at = now() where id = 1;
  v_now := private.app_now();
  delete from private.handoff_tokens; delete from private.used_requests; delete from private.rate_events;
  delete from public.incidents; delete from public.booking_access; delete from public.bookings;
  update public.seat_status ss set status = f.status,
    verified_at = case when f.status = 'UNKNOWN' then null else v_now end,
    evidence = case when f.status = 'UNKNOWN' then 'NOT_VERIFIED' else 'SIMULATED_FIXTURE' end,
    reason = case when f.status = 'UNKNOWN' then 'Not reached in the simulated walk' else null end,
    incident_id = null, claim_state = null, claim_kind = null, claim_created_at = null, claim_start_at = null,
    claim_grace_deadline = null, claim_checked_in_at = null, claim_session_end = null, updated_at = now()
  from private.fixture_status f where f.seat_id = ss.seat_id;
  update public.demo_settings set fixture_loaded_at = v_now where id = 1;
  perform setval('public.booking_no', 400); perform setval('public.incident_no', 1, false);
  perform private.log('SIM_RESET', '{}'::jsonb);
  return private.ok('RESET', 'Shared demo data reset to the simulated fixture.');
end $$;

-- Printable seat labels (opaque tokens) for a supervised demo. Closed unless toolkit_open.
create or replace function public.demo_seat_labels() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g jsonb := private.toolkit_guard();
begin
  if g is not null then return g; end if;
  return private.ok('LABELS', 'Seat label tokens (demo printing only).',
    jsonb_build_object('labels', (select jsonb_agg(jsonb_build_object('seatId', seat_id, 'token', token) order by seat_id) from private.seat_tokens)));
end $$;

create or replace function public.recent_audit(p_limit int default 60) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g jsonb := private.toolkit_guard();
begin
  if g is not null then return g; end if;
  return private.ok('AUDIT', 'Recent audit entries (no user identifiers).', jsonb_build_object('audit',
    coalesce((select jsonb_agg(jsonb_build_object('at', private.ms(at), 'type', type) || detail order by id desc)
     from (select * from private.audit order by id desc limit least(greatest(p_limit, 1), 200)) x), '[]'::jsonb)));
end $$;

-- ---------- execution grants ----------
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.has_booking_access(text) to authenticated;

grant execute on function public.get_snapshot()   to anon, authenticated;
grant execute on function public.process_due()    to anon, authenticated;
grant execute on function public.start_demo_session(text)           to authenticated;
grant execute on function public.reserve_seat(text, bigint)         to authenticated;
grant execute on function public.cancel_booking(text)               to authenticated;
grant execute on function public.check_in(text, text, text, text)   to authenticated;
grant execute on function public.check_out(text, text)              to authenticated;
grant execute on function public.request_renewal(text)              to authenticated;
grant execute on function public.report_problem(text, text, text)   to authenticated;
grant execute on function public.create_handoff(text)               to authenticated;
grant execute on function public.redeem_handoff(text)               to authenticated;
grant execute on function public.revoke_device(text, uuid)          to authenticated;
grant execute on function public.sim_verification_walk()            to authenticated;
grant execute on function public.set_demo_controls(bigint, text, boolean) to authenticated;
grant execute on function public.reset_demo()                       to authenticated;
grant execute on function public.demo_seat_labels()                 to authenticated;
grant execute on function public.recent_audit(int)                  to authenticated;
