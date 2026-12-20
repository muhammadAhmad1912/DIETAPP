-- Pantry <-> shopping loop: usual amount per pantry item, a "don't suggest"
-- flag, and amounts + pantry link on shopping (grocery) items. Additive only.
alter table public.inventory_items
  add column if not exists usual_qty numeric check (usual_qty is null or usual_qty > 0),
  add column if not exists shop_skip boolean not null default false;
comment on column public.inventory_items.usual_qty is 'How much the user usually buys/keeps (in the item''s unit); default amount on the shopping list';
comment on column public.inventory_items.shop_skip is 'User dismissed the running-low suggestion; cleared when restocked';

alter table public.grocery_items
  add column if not exists quantity numeric check (quantity is null or quantity > 0),
  add column if not exists unit text,
  add column if not exists pantry_item_id uuid references public.inventory_items (id) on delete set null;
create index if not exists grocery_items_pantry_idx
  on public.grocery_items (pantry_item_id) where pantry_item_id is not null;
