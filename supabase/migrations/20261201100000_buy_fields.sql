-- v2 Buy editor: unit and whether the price is per unit or for the whole line. Additive only.
alter table public.items add column if not exists unit text;
alter table public.items add column if not exists price_basis text check (price_basis in ('unit', 'total'));
