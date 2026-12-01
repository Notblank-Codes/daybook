-- v2 P1.1 item editor: how long before the item's time to remind.
-- Minutes; NULL = at the time (what M1 captures meant), -1 = no reminder. Additive only.
alter table public.items add column if not exists remind_before integer;
