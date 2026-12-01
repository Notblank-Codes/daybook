-- Daybook schema. Mirrors web/src/data/schema.ts.
-- Every row belongs to one user. Row Level Security means only that user can
-- read or write it. Rows are never hard-deleted: deleted_at marks a tombstone.

create table public.items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('do', 'buy', 'plan_step')),
  title text,
  notes text,
  status text not null default 'open' check (status in ('open', 'done', 'someday', 'let_go')),
  due_on text,
  remind_at text,
  completed_at text,
  focused_on text,
  plan_id uuid,
  list_group text,
  price_minor bigint,
  currency text,
  quantity text,
  recurrence_rule text,
  created_at text,
  updated_at text,
  deleted_at text
);

create table public.plans (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text,
  target_date text,
  notes text,
  next_step_item_id uuid,
  archived_at text,
  created_at text,
  updated_at text,
  deleted_at text
);

create table public.journal_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date text,
  text text,
  mood smallint check (mood between 1 and 5),
  photo_refs text,
  prompt_id text,
  created_at text,
  updated_at text,
  deleted_at text
);

create index items_user_idx on public.items (user_id);
create index plans_user_idx on public.plans (user_id);
create index journal_user_idx on public.journal_entries (user_id);

-- The app never decides ownership: the server stamps every write with the
-- signed-in user, so a device can't write into someone else's rows.
create function public.stamp_owner() returns trigger
language plpgsql security invoker as $$
begin
  new.user_id := auth.uid();
  return new;
end $$;

create trigger items_owner before insert or update on public.items
  for each row execute function public.stamp_owner();
create trigger plans_owner before insert or update on public.plans
  for each row execute function public.stamp_owner();
create trigger journal_owner before insert or update on public.journal_entries
  for each row execute function public.stamp_owner();

-- Row Level Security on every table.
alter table public.items enable row level security;
alter table public.plans enable row level security;
alter table public.journal_entries enable row level security;

create policy "own items" on public.items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own plans" on public.plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own journal" on public.journal_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- PowerSync reads changes from this publication.
create publication powersync for table public.items, public.plans, public.journal_entries;
