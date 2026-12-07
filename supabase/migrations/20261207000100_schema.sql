-- =====================================================================================
-- Library Seat Availability and User Access — Concept 1 (QR reservation) prototype
-- Migration 1/4: schema, constraints, indexes, row-level security, grants.
--
-- Scope: student-facing controlled prototype. Demo sessions are Supabase ANONYMOUS
-- sign-ins (no NIM, no campus SSO). The seat fixture is SIMULATED, not live occupancy.
-- All writes go through SECURITY DEFINER functions (migration 2); clients get read-only
-- access through RLS and can never write tables directly.
-- =====================================================================================

create schema if not exists private;
revoke all on schema private from public;

-- ---------- reference data (public read) ----------

create table public.areas (
  id          text primary key,
  name        text not null,
  phase       text not null check (phase in ('PHASE_1','PHASE_2','EXCLUDED')),
  seat_type   text check (seat_type in ('INDIVIDUAL','WITH_PC','CUBICLE','GROUP6')),
  seat_count  int  not null check (seat_count > 0),
  hold_cap    int  check (hold_cap >= 0),
  check (phase <> 'PHASE_1' or (seat_type is not null and hold_cap is not null and hold_cap <= seat_count))
);

create table public.seats (
  id        text primary key,
  area_id   text not null references public.areas(id),
  seat_type text check (seat_type in ('INDIVIDUAL','WITH_PC','CUBICLE','GROUP6')),
  phase     text not null check (phase in ('PHASE_1','PHASE_2','EXCLUDED'))
);
create index seats_area_idx on public.seats(area_id);

create table public.report_reasons (
  code     text primary key,
  disputes boolean not null
);

-- ---------- demo settings (one row; changed only through gated functions / SQL editor) ----------

create table public.demo_settings (
  id               int primary key default 1 check (id = 1),
  calendar         text not null default 'term' check (calendar in ('term','break')),
  outage           boolean not null default false,
  clock_offset_ms  bigint not null default 0,
  -- When false, clock/calendar/outage/reset/label printing are refused for everyone.
  -- Enable for a supervised demo:  update public.demo_settings set toolkit_open = true;
  toolkit_open     boolean not null default false,
  fixture_loaded_at timestamptz,
  updated_at       timestamptz not null default now()
);
insert into public.demo_settings (id) values (1);

-- ---------- physical seat status (public read, anonymous claim summary) ----------
-- status is the last RECORDED physical observation (here: simulated fixture or a fail-closed
-- reset). claim_* mirrors the seat's active booking without identifying who holds it, so every
-- device can render HELD/OCCUPIED and hold-cap counts in realtime.

create table public.seat_status (
  seat_id        text primary key references public.seats(id),
  area_id        text not null references public.areas(id),
  status         text not null default 'UNKNOWN' check (status in
                   ('AVAILABLE','OCCUPIED','BELONGINGS_ONLY','TEMPORARILY_UNATTENDED','HELD','OUT_OF_SERVICE','UNKNOWN')),
  verified_at    timestamptz,
  evidence       text not null default 'NOT_VERIFIED',
  reason         text,
  incident_id    text,
  claim_state    text check (claim_state in ('HELD','CHECKED_IN')),
  claim_kind     text check (claim_kind in ('ADVANCE','WALK_IN')),
  claim_created_at   timestamptz,
  claim_start_at     timestamptz,
  claim_grace_deadline timestamptz,
  claim_checked_in_at timestamptz,
  claim_session_end  timestamptz,
  updated_at     timestamptz not null default now(),
  check (status <> 'AVAILABLE' or verified_at is not null)
);
create index seat_status_area_idx on public.seat_status(area_id);

-- ---------- demo student sessions (one per anonymous auth user) ----------

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  demo_label  text not null default 'Demo Student' check (char_length(demo_label) between 1 and 40),
  created_at  timestamptz not null default now()
);

-- ---------- bookings ----------

create sequence public.booking_no start 401;
create sequence public.incident_no start 1;

create table public.bookings (
  id              text primary key,
  seat_id         text not null references public.seats(id),
  area_id         text not null references public.areas(id),
  seat_type       text not null,
  owner_id        uuid not null references public.profiles(id) on delete cascade,
  student_label   text not null,
  kind            text not null check (kind in ('ADVANCE','WALK_IN')),
  state           text not null check (state in
                    ('REQUESTED','HELD','CHECKED_IN','CHECKED_OUT','CANCELLED','EXPIRED','DISPUTED')),
  created_at      timestamptz not null,
  start_at        timestamptz not null,
  grace_deadline  timestamptz,
  checked_in_at   timestamptz,
  session_end     timestamptz,
  ended_at        timestamptz,
  checkin_method  text,
  flags           jsonb not null default '[]'::jsonb,
  renewal         jsonb,
  history         jsonb not null default '[]'::jsonb,
  updated_at      timestamptz not null default now(),
  check (kind <> 'ADVANCE' or grace_deadline is not null),
  check (state <> 'CHECKED_IN' or (checked_in_at is not null and session_end is not null))
);
-- Database-enforced invariants (Table 6.1): at most one active booking per seat and per owner.
create unique index bookings_one_active_per_seat  on public.bookings(seat_id)  where state in ('HELD','CHECKED_IN');
create unique index bookings_one_active_per_owner on public.bookings(owner_id) where state in ('HELD','CHECKED_IN');
create index bookings_state_idx on public.bookings(state);
create index bookings_area_state_idx on public.bookings(area_id, state, kind);

-- Which demo sessions (devices) may see / act on a booking. OWNER = the session that made it;
-- DELEGATE = a device that redeemed a one-time handoff QR.
create table public.booking_access (
  booking_id  text not null references public.bookings(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role        text not null check (role in ('OWNER','DELEGATE')),
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  primary key (booking_id, user_id)
);
create index booking_access_user_idx on public.booking_access(user_id) where revoked_at is null;

create table public.incidents (
  id                  text primary key,
  seat_id             text not null references public.seats(id),
  area_id             text not null references public.areas(id),
  reason              text not null references public.report_reasons(code),
  note                text not null default '' check (char_length(note) <= 280),
  created_at          timestamptz not null,
  reporter_id         uuid not null references public.profiles(id) on delete cascade,
  booking_id          text references public.bookings(id),
  status              text not null default 'PENDING_STAFF_VERIFICATION'
                        check (status in ('PENDING_STAFF_VERIFICATION'))  -- no staff console in this prototype
);
create index incidents_seat_idx on public.incidents(seat_id, status);

-- ---------- private (never exposed through the API) ----------

create table private.seat_tokens (
  seat_id  text primary key references public.seats(id),
  token    text not null unique check (char_length(token) >= 24)
);

create table private.handoff_tokens (
  token_hash   bytea primary key,           -- sha256 of the raw token; raw token is never stored
  booking_id   text not null references public.bookings(id) on delete cascade,
  created_by   uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null,
  expires_at   timestamptz not null,
  consumed_at  timestamptz,
  consumed_by  uuid,
  check (expires_at > created_at)
);
create index handoff_tokens_booking_idx on private.handoff_tokens(booking_id);

create table private.used_requests (
  request_id text primary key,
  user_id    uuid not null,
  used_at    timestamptz not null default now()
);

create table private.rate_events (
  user_id  uuid not null,
  kind     text not null,
  at       timestamptz not null default now()
);
create index rate_events_idx on private.rate_events(user_id, kind, at);

create table private.audit (
  id      bigserial primary key,
  at      timestamptz not null,
  actor   uuid,
  type    text not null,
  detail  jsonb not null default '{}'::jsonb
);

-- ---------- row-level security ----------

alter table public.areas          enable row level security;
alter table public.seats          enable row level security;
alter table public.report_reasons enable row level security;
alter table public.demo_settings  enable row level security;
alter table public.seat_status    enable row level security;
alter table public.profiles       enable row level security;
alter table public.bookings       enable row level security;
alter table public.booking_access enable row level security;
alter table public.incidents      enable row level security;

create policy areas_read          on public.areas          for select to anon, authenticated using (true);
create policy seats_read          on public.seats          for select to anon, authenticated using (true);
create policy reasons_read        on public.report_reasons for select to anon, authenticated using (true);
create policy demo_settings_read  on public.demo_settings  for select to anon, authenticated using (true);
create policy seat_status_read    on public.seat_status    for select to anon, authenticated using (true);

create policy profiles_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));

-- Helper used by policies: does the caller hold unrevoked access to this booking?
create or replace function private.has_booking_access(p_booking text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.booking_access a
    where a.booking_id = p_booking and a.user_id = (select auth.uid()) and a.revoked_at is null
  );
$$;
revoke all on function private.has_booking_access(text) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_booking_access(text) to authenticated;

create policy bookings_authorized on public.bookings for select to authenticated
  using (private.has_booking_access(id));

create policy booking_access_own on public.booking_access for select to authenticated
  using (user_id = (select auth.uid()) or private.has_booking_access(booking_id));

create policy incidents_own on public.incidents for select to authenticated
  using (reporter_id = (select auth.uid()) or (booking_id is not null and private.has_booking_access(booking_id)));

-- No insert/update/delete policies exist: direct writes are denied. Remove table write grants
-- as a second layer (Supabase grants them to anon/authenticated by default).
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
grant select on public.areas, public.seats, public.report_reasons, public.demo_settings, public.seat_status to anon, authenticated;
grant select on public.profiles, public.bookings, public.booking_access, public.incidents to authenticated;
revoke all on all tables in schema private from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
