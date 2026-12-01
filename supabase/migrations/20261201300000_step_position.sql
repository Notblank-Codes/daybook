-- v2 P1.5 plan detail: manual order of plan steps (1, 2, 3...). NULL = not reordered yet,
-- sorted after positioned steps by created_at. Additive only.
alter table public.items add column if not exists position double precision;
