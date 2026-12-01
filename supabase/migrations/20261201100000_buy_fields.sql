-- v2 Buy editor: unit, and whether the price is per unit or for the whole line ('unit' | 'total',
-- NULL = total). Additive only. Applied to the live project 2026-12-01.
alter table public.items add column if not exists unit text;
alter table public.items add column if not exists price_basis text;
