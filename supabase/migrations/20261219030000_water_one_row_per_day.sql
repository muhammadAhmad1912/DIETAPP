-- Water: one row per account per day holding the day's total, instead of
-- one row per drink. Existing rows are merged; totals are preserved.

-- 1) Merge live rows into the earliest row of each day.
with days as (
  select user_id, log_date,
         sum(amount_ml) as total,
         max(logged_at) as last_at,
         (array_agg(id order by created_at, id))[1] as keep_id
  from public.water_logs
  where deleted_at is null
  group by user_id, log_date
)
update public.water_logs w
set amount_ml = least(d.total, 20000), logged_at = d.last_at
from days d
where w.id = d.keep_id;

-- 2) Remove the merged-away rows and old deletion markers.
delete from public.water_logs w
where w.deleted_at is not null
   or exists (
     select 1 from public.water_logs k
     where k.user_id = w.user_id and k.log_date = w.log_date
       and k.deleted_at is null
       and (k.created_at, k.id) < (w.created_at, w.id)
   );

-- 3) One row per day from now on; a day's total can go above 5 L.
alter table public.water_logs drop constraint if exists water_logs_amount_ml_check;
alter table public.water_logs
  add constraint water_logs_amount_ml_check check (amount_ml > 0 and amount_ml <= 20000);
alter table public.water_logs
  add constraint water_logs_user_day_unique unique (user_id, log_date);

comment on table public.water_logs is 'One row per user per day: amount_ml is the day''s total';
