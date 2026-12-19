-- Pantry P1: expiry, low-stock level, unit size, and a link from logged food
-- back to the pantry item it came from. Additive only.

alter table public.inventory_items
  add column if not exists expiry_date date,
  add column if not exists low_at numeric check (low_at is null or low_at >= 0),
  add column if not exists unit_size_g numeric check (unit_size_g is null or unit_size_g > 0);

comment on column public.inventory_items.expiry_date is 'Best-before / use-by date (optional)';
comment on column public.inventory_items.low_at is 'Warn when quantity drops to this (in the item''s unit)';
comment on column public.inventory_items.unit_size_g is 'Grams (or ml) in one unit, e.g. one egg = 50';

-- A deleted (soft-deleted) item must not block adding the same barcode again.
drop index if exists public.inventory_items_user_barcode_unique;
create unique index inventory_items_user_barcode_unique
  on public.inventory_items (user_id, barcode)
  where barcode is not null and deleted_at is null;

create index if not exists inventory_items_expiry_idx
  on public.inventory_items (user_id, expiry_date)
  where expiry_date is not null and deleted_at is null;

alter table public.meal_items
  add column if not exists pantry_item_id uuid references public.inventory_items (id) on delete set null;

create index if not exists meal_items_pantry_idx
  on public.meal_items (pantry_item_id) where pantry_item_id is not null;
