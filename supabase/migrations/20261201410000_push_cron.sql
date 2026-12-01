-- Run AFTER the send-reminders Edge Function is deployed (Verify JWT off).
-- Every minute: ask the function to send due reminders. Daily: prune old send records.
-- The minute ping also keeps the free Supabase project from pausing.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(jobid) from cron.job where jobname in ('daybook-reminders', 'daybook-prune-push');

select cron.schedule('daybook-reminders', '* * * * *', $$
  select net.http_post(
    url := 'https://jhmypzsatzovzvonppef.supabase.co/functions/v1/send-reminders',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);

select cron.schedule('daybook-prune-push', '17 3 * * *', $$ select public.prune_push_sent(); $$);
