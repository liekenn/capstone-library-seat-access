-- OPTIONAL. Runs expiry/closing processing every minute even when no browser is open.
-- Without it, expiry is still applied lazily: every RPC and every client poll calls process_due().
-- Enable the pg_cron extension first (Dashboard → Database → Extensions → pg_cron).
select cron.schedule('akl-process-due', '* * * * *', $$select public.process_due()$$);
-- To remove: select cron.unschedule('akl-process-due');
