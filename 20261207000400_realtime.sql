-- Migration 4/4: Realtime. Clients subscribe to postgres_changes on these tables; RLS decides which
-- rows each demo session receives. The UI also polls get_snapshot() every 15 s as a fallback.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
alter publication supabase_realtime add table public.seat_status, public.bookings, public.booking_access, public.incidents, public.demo_settings;
