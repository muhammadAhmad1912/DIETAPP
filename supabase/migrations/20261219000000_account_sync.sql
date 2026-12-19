-- =====================================================================
-- Diet Tracker: per-account sync tables + 2-year monthly condensing
-- DRAFT — not applied yet. Additive only: nothing existing is dropped.
--
-- Conventions for every synced table
--   id          uuid, generated on the phone (works offline)
--   user_id     owner; defaults to the signed-in user; RLS = own rows only
--   created_at / updated_at   updated_at drives "pull changes since"
--   deleted_at  soft delete so other devices learn about deletions;
--               purged for real after 30 days
--   log_date    the phone's local calendar day (avoids timezone bugs)
-- Kinds (meal type, source…) are text + check constraints, not enums,
-- so new values can be added later without a type migration.
-- =====================================================================

create extension if not exists "pgcrypto";

-- Reused updated_at trigger (same body as the inventory migration)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. profiles — add body stats and preferences (all nullable/defaulted)
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists age integer check (age is null or (age > 0 and age < 130)),
  add column if not exists height_cm numeric(5, 1) check (height_cm is null or height_cm > 0),
  add column if not exists weight_kg numeric(5, 1) check (weight_kg is null or weight_kg > 0),
  add column if not exists sex text check (sex is null or sex in ('male', 'female', 'other')),
  add column if not exists activity_level text check (
    activity_level is null
    or activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')
  ),
  add column if not exists goal text check (goal is null or goal in ('lose', 'maintain', 'gain')),
  add column if not exists water_goal_ml integer not null default 2500 check (water_goal_ml > 0),
  add column if not exists theme_preference text not null default 'system'
    check (theme_preference in ('system', 'light', 'dark')),
  add column if not exists onboarding_completed boolean not null default false;

-- Accounts created before the signup trigger existed have no profile row.
insert into public.profiles (id, email, display_name)
select u.id, u.email, split_part(u.email, '@', 1)
from auth.users u
on conflict (id) do nothing;

-- Pantry joins the sync scheme (soft delete only; nothing else changes).
alter table public.inventory_items
  add column if not exists deleted_at timestamptz;

-- ---------------------------------------------------------------------
-- 2. goals — calorie/macro targets with history
-- ---------------------------------------------------------------------
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  calorie_goal integer not null check (calorie_goal > 0),
  protein_g numeric(7, 1) not null check (protein_g >= 0),
  carbs_g numeric(7, 1) not null check (carbs_g >= 0),
  fat_g numeric(7, 1) not null check (fat_g >= 0),
  effective_from date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists goals_user_day_unique
  on public.goals (user_id, effective_from) where deleted_at is null;

-- ---------------------------------------------------------------------
-- 3. foods — personal food library (scanned, custom, AI-estimated)
--    Food photos are NOT here: they live only on the phone.
-- ---------------------------------------------------------------------
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  brand text,
  barcode text,
  serving_size_g numeric(8, 1) not null default 100 check (serving_size_g > 0),
  calories numeric(8, 1) not null default 0 check (calories >= 0),
  protein_g numeric(7, 1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(7, 1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(7, 1) not null default 0 check (fat_g >= 0),
  fiber_g numeric(7, 1) check (fiber_g is null or fiber_g >= 0),
  source text not null default 'custom'
    check (source in ('local', 'open_food_facts', 'custom', 'ai')),
  is_favorite boolean not null default false,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists foods_user_barcode_unique
  on public.foods (user_id, barcode) where barcode is not null and deleted_at is null;

-- ---------------------------------------------------------------------
-- 4. meals + meal_items
--    Items keep their own copy of name and macros, so editing or
--    deleting a food never rewrites history.
-- ---------------------------------------------------------------------
create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  logged_at timestamptz not null default now(),
  log_date date not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists meals_user_date_idx on public.meals (user_id, log_date desc);

create table if not exists public.meal_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  meal_id uuid not null references public.meals (id) on delete cascade,
  food_id uuid references public.foods (id) on delete set null,
  food_name text not null,
  servings numeric(7, 2) not null default 1 check (servings > 0),
  serving_size_g numeric(8, 1) not null check (serving_size_g > 0),
  calories numeric(8, 1) not null check (calories >= 0),
  protein_g numeric(7, 1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(7, 1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(7, 1) not null default 0 check (fat_g >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists meal_items_meal_idx on public.meal_items (meal_id);

-- ---------------------------------------------------------------------
-- 5. weight_logs (max one live weigh-in per day) and water_logs
-- ---------------------------------------------------------------------
create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weight_kg numeric(5, 1) not null check (weight_kg > 0 and weight_kg < 700),
  logged_at timestamptz not null default now(),
  log_date date not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists weight_logs_user_day_unique
  on public.weight_logs (user_id, log_date) where deleted_at is null;

create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount_ml integer not null check (amount_ml > 0 and amount_ml <= 5000),
  logged_at timestamptz not null default now(),
  log_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists water_logs_user_date_idx on public.water_logs (user_id, log_date desc);

-- ---------------------------------------------------------------------
-- 6. meal planner + grocery list
-- ---------------------------------------------------------------------
create table if not exists public.meal_plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_date date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id uuid references public.foods (id) on delete set null,
  food_name text not null,
  grams numeric(8, 1) not null check (grams > 0),
  serving_size_g numeric(8, 1) not null default 100 check (serving_size_g > 0),
  calories numeric(8, 1) not null default 0,
  protein_g numeric(7, 1) not null default 0,
  carbs_g numeric(7, 1) not null default 0,
  fat_g numeric(7, 1) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists meal_plan_items_user_date_idx
  on public.meal_plan_items (user_id, plan_date);

create table if not exists public.grocery_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  food_id uuid references public.foods (id) on delete set null,
  name text not null,
  total_grams numeric(9, 1) not null default 0,
  serving_size_g numeric(8, 1) not null default 100,
  note text,
  checked boolean not null default false,
  manual boolean not null default false,
  source_count integer not null default 1,
  plan_dates date[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------
-- 7. user_settings — one row per account (reminders etc.)
-- ---------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  notifications jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 8. monthly_summaries — what remains of months older than 2 years
--    Written only by condense_old_logs(); users can read their own.
-- ---------------------------------------------------------------------
create table if not exists public.monthly_summaries (
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  days_logged integer not null default 0,
  meals_count integer not null default 0,
  avg_calories numeric(8, 1),
  avg_protein_g numeric(7, 1),
  avg_carbs_g numeric(7, 1),
  avg_fat_g numeric(7, 1),
  days_on_target integer not null default 0,
  avg_water_ml numeric(8, 1),
  weight_start_kg numeric(5, 1),
  weight_end_kg numeric(5, 1),
  weight_avg_kg numeric(5, 1),
  top_foods jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);

-- ---------------------------------------------------------------------
-- Triggers, sync indexes, row-level security
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'goals', 'foods', 'meals', 'meal_items', 'weight_logs', 'water_logs',
    'meal_plan_items', 'grocery_items'
  ]
  loop
    execute format('drop trigger if exists %1$s_set_updated_at on public.%1$s', t);
    execute format(
      'create trigger %1$s_set_updated_at before update on public.%1$s
         for each row execute function public.set_updated_at()', t);
    -- "give me everything that changed since X" for sync
    execute format(
      'create index if not exists %1$s_user_updated_idx on public.%1$s (user_id, updated_at)', t);
    execute format('alter table public.%s enable row level security', t);
    execute format('drop policy if exists "Own rows" on public.%s', t);
    execute format(
      'create policy "Own rows" on public.%s for all to authenticated
         using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format(
      'grant select, insert, update, delete on public.%s to authenticated', t);
  end loop;
end $$;

-- A meal item may only point at one of your own meals.
drop policy if exists "Own rows" on public.meal_items;
create policy "Own rows" on public.meal_items for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.meals m where m.id = meal_id and m.user_id = auth.uid())
  );

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();
alter table public.user_settings enable row level security;
drop policy if exists "Own row" on public.user_settings;
create policy "Own row" on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_settings to authenticated;

alter table public.monthly_summaries enable row level security;
drop policy if exists "Read own summaries" on public.monthly_summaries;
create policy "Read own summaries" on public.monthly_summaries for select to authenticated
  using (user_id = auth.uid());
grant select on public.monthly_summaries to authenticated;

-- ---------------------------------------------------------------------
-- 9. Condensing: months older than 2 years -> monthly_summaries,
--    then the detailed rows for those months are removed.
--    Also purges soft-deleted rows after 30 days and old plan items.
-- ---------------------------------------------------------------------
create or replace function public.condense_old_logs(keep interval default interval '2 years')
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  cutoff date := date_trunc('month', current_date - keep)::date;
  written integer;
begin
  with day_totals as (
    select m.user_id,
           m.log_date,
           count(distinct m.id) as meals,
           coalesce(sum(i.calories), 0) as cal,
           coalesce(sum(i.protein_g), 0) as p,
           coalesce(sum(i.carbs_g), 0) as c,
           coalesce(sum(i.fat_g), 0) as f
    from meals m
    left join meal_items i on i.meal_id = m.id and i.deleted_at is null
    where m.deleted_at is null and m.log_date < cutoff
    group by m.user_id, m.log_date
  ),
  day_goal as (
    select d.*,
           (select g.calorie_goal from goals g
             where g.user_id = d.user_id and g.deleted_at is null
               and g.effective_from <= d.log_date
             order by g.effective_from desc limit 1) as goal
    from day_totals d
  ),
  food_month as (
    select user_id, month,
           jsonb_agg(jsonb_build_object('name', name, 'times', times) order by times desc) as top
    from (
      select m.user_id,
             date_trunc('month', m.log_date)::date as month,
             min(i.food_name) as name,
             count(*) as times,
             row_number() over (
               partition by m.user_id, date_trunc('month', m.log_date)
               order by count(*) desc) as rn
      from meals m
      join meal_items i on i.meal_id = m.id and i.deleted_at is null
      where m.deleted_at is null and m.log_date < cutoff
      group by m.user_id, date_trunc('month', m.log_date), lower(i.food_name)
    ) ranked
    where rn <= 5
    group by user_id, month
  ),
  food_days as (
    select user_id,
           date_trunc('month', log_date)::date as month,
           count(*) as days_logged,
           sum(meals) as meals_count,
           avg(cal) as avg_cal,
           avg(p) as avg_p,
           avg(c) as avg_c,
           avg(f) as avg_f,
           count(*) filter (where goal is not null and cal between goal * 0.9 and goal * 1.1)
             as on_target
    from day_goal
    group by user_id, date_trunc('month', log_date)
  ),
  water_month as (
    select user_id, date_trunc('month', log_date)::date as month,
           sum(amount_ml)::numeric / count(distinct log_date) as avg_ml
    from water_logs
    where deleted_at is null and log_date < cutoff
    group by user_id, date_trunc('month', log_date)
  ),
  weight_month as (
    select user_id, date_trunc('month', log_date)::date as month,
           (array_agg(weight_kg order by log_date asc))[1] as w_start,
           (array_agg(weight_kg order by log_date desc))[1] as w_end,
           avg(weight_kg) as w_avg
    from weight_logs
    where deleted_at is null and log_date < cutoff
    group by user_id, date_trunc('month', log_date)
  ),
  months as (
    select user_id, month from food_days
    union select user_id, month from water_month
    union select user_id, month from weight_month
  )
  insert into monthly_summaries (
    user_id, month, days_logged, meals_count, avg_calories, avg_protein_g, avg_carbs_g,
    avg_fat_g, days_on_target, avg_water_ml, weight_start_kg, weight_end_kg, weight_avg_kg,
    top_foods
  )
  select mo.user_id, mo.month,
         coalesce(fd.days_logged, 0), coalesce(fd.meals_count, 0),
         fd.avg_cal, fd.avg_p, fd.avg_c, fd.avg_f, coalesce(fd.on_target, 0),
         wa.avg_ml, we.w_start, we.w_end, we.w_avg,
         coalesce(fm.top, '[]'::jsonb)
  from months mo
  left join food_days fd on fd.user_id = mo.user_id and fd.month = mo.month
  left join food_month fm on fm.user_id = mo.user_id and fm.month = mo.month
  left join water_month wa on wa.user_id = mo.user_id and wa.month = mo.month
  left join weight_month we on we.user_id = mo.user_id and we.month = mo.month
  on conflict (user_id, month) do nothing;

  get diagnostics written = row_count;

  -- Remove the detail that is now summarised (meal_items go with their meal).
  delete from meals where log_date < cutoff;
  delete from water_logs where log_date < cutoff;
  delete from weight_logs where log_date < cutoff;

  -- Old plans are not history; keep 90 days.
  delete from meal_plan_items where plan_date < current_date - 90;

  -- Soft-deleted rows: every device has had 30 days to sync the deletion.
  delete from meal_items where deleted_at < now() - interval '30 days';
  delete from meals where deleted_at < now() - interval '30 days';
  delete from water_logs where deleted_at < now() - interval '30 days';
  delete from weight_logs where deleted_at < now() - interval '30 days';
  delete from foods where deleted_at < now() - interval '30 days';
  delete from goals where deleted_at < now() - interval '30 days';
  delete from meal_plan_items where deleted_at < now() - interval '30 days';
  delete from grocery_items where deleted_at < now() - interval '30 days';
  delete from inventory_items where deleted_at < now() - interval '30 days';

  return written;
end;
$$;

-- Only the scheduler may run it, never the app.
revoke all on function public.condense_old_logs(interval) from public, anon, authenticated;

-- Run at 03:00 UTC on the 1st of every month (pg_cron is free on Supabase).
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('condense-old-logs', '0 3 1 * *', $$select public.condense_old_logs()$$);
