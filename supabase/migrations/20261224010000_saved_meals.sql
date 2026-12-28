-- Meals the user saved to log again in one tap. Private to each account.
create table if not exists public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  -- Foods as saved: name, brand, grams and nutrition for those grams.
  items jsonb not null check (
    case when jsonb_typeof(items) = 'array' then jsonb_array_length(items) between 1 and 60 else false end
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists saved_meals_user_updated_idx on public.saved_meals (user_id, updated_at);
create trigger saved_meals_set_updated_at before update on public.saved_meals
  for each row execute function public.set_updated_at();
alter table public.saved_meals enable row level security;
revoke all on public.saved_meals from anon, authenticated;
grant select, insert, update, delete on public.saved_meals to authenticated;
create policy "Own rows" on public.saved_meals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
