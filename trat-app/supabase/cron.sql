-- Optional, and worth doing before cold email is switched on: starts $TRAT's scheduled run every 10 minutes, so emails
-- are spread through the working day and replies are answered quickly. Without it the run happens once a day.
-- 1. Replace PASTE_CRON_SECRET_HERE with the same value as CRON_SECRET in Vercel.
-- 2. Run this in Supabase, SQL Editor. Running it again replaces the schedule.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'trat-tick',
  '*/10 * * * *',
  $$ select net.http_get(
       url := 'https://hellostrat.com/api/desk?op=tick',
       headers := '{"authorization": "Bearer PASTE_CRON_SECRET_HERE"}'::jsonb,
       timeout_milliseconds := 60000
     ); $$
);

-- To stop it later: select cron.unschedule('trat-tick');
