-- Push reminders when Daybook is closed (P1.8 part 2). Free tier only: pg_cron + pg_net call
-- the send-reminders Edge Function once a minute (see 20261201410000_push_cron.sql).

-- One row per device that allowed alerts. The browser's push endpoint is the key.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  tz text,
  device text,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "own push subscriptions" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Which reminders were already pushed, so each one is sent once. Server only.
create table if not exists public.push_sent (
  item_id uuid not null,
  fire_at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (item_id, fire_at)
);
alter table public.push_sent enable row level security;

-- The VAPID key pair, made by the Edge Function on first use. RLS on with no policies:
-- only the service role (the Edge Function) can read it.
create table if not exists public.push_keys (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null
);
alter table public.push_keys enable row level security;

-- remind_at is ISO text written by the app; a malformed value must never break the scheduler.
create or replace function public.try_timestamptz(t text) returns timestamptz
language plpgsql immutable as $$
begin
  return t::timestamptz;
exception when others then
  return null;
end $$;

-- Reminders due in the last 15 minutes that were not pushed yet. Claims them in the same
-- statement, so two overlapping runs never send the same reminder twice.
create or replace function public.claim_due_reminders()
returns table (item_id uuid, user_id uuid, title text, remind_at text, due_on text)
language sql security definer set search_path = public as $$
  with due as (
    select i.id, i.user_id, i.title, i.remind_at, i.due_on,
           public.try_timestamptz(i.remind_at) - coalesce(i.remind_before, 0) * interval '1 minute' as fire
    from public.items i
    where i.deleted_at is null and i.status = 'open' and i.remind_at is not null
      and coalesce(i.remind_before, 0) <> -1
  ), claimed as (
    insert into public.push_sent (item_id, fire_at)
    select id, fire from due where fire <= now() and fire > now() - interval '15 minutes'
    on conflict do nothing
    returning push_sent.item_id, push_sent.fire_at
  )
  select d.id, d.user_id, d.title, d.remind_at, d.due_on
  from due d join claimed c on c.item_id = d.id and c.fire_at = d.fire;
$$;
revoke execute on function public.claim_due_reminders() from public, anon, authenticated;
grant execute on function public.claim_due_reminders() to service_role;

-- Old send records are only needed for a day.
create or replace function public.prune_push_sent() returns void
language sql security definer set search_path = public as $$
  delete from public.push_sent where sent_at < now() - interval '2 days';
$$;
revoke execute on function public.prune_push_sent() from public, anon, authenticated;
grant execute on function public.prune_push_sent() to service_role;
