-- Counts AI uses per person per day, so the free Gemini quota is shared fairly.
-- Written only by the ai-meal server function; people can read their own rows.
-- Days follow Google's quota, which resets at midnight Pacific time.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('text', 'photo', 'receipt')),
  used int not null default 0 check (used >= 0),   -- answers the person got
  tries int not null default 0 check (tries >= 0), -- calls sent to Google
  primary key (user_id, day, kind)
);

create index if not exists ai_usage_day_idx on public.ai_usage (day);

alter table public.ai_usage enable row level security;

revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;
grant select, insert, update, delete on public.ai_usage to service_role;

drop policy if exists "Read own AI usage" on public.ai_usage;
create policy "Read own AI usage" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- Take one use, or say why not. One at a time, so two taps can't pass the limit.
create or replace function public.ai_take(p_user uuid, p_kind text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  c_user_limit constant int := 10;
  c_user_tries constant int := 30;
  c_app_limit constant int := 450;
  v_day date := (now() at time zone 'America/Los_Angeles')::date;
  v_resets timestamptz := (v_day + 1)::timestamp at time zone 'America/Los_Angeles';
  v_app int;
  v_used int;
  v_tries int;
begin
  perform pg_advisory_xact_lock(hashtext('ai_usage'));
  delete from public.ai_usage where day < v_day - 30;

  select coalesce(sum(tries), 0) into v_app from public.ai_usage where day = v_day;
  select coalesce(sum(used), 0), coalesce(sum(tries), 0) into v_used, v_tries
    from public.ai_usage where day = v_day and user_id = p_user;

  if v_used >= c_user_limit or v_tries >= c_user_tries then
    return jsonb_build_object('ok', false, 'code', 'limit_user', 'left', 0, 'resets_at', v_resets);
  end if;
  if v_app >= c_app_limit then
    return jsonb_build_object('ok', false, 'code', 'limit_app', 'left', c_user_limit - v_used, 'resets_at', v_resets);
  end if;

  insert into public.ai_usage as u (user_id, day, kind, used, tries)
  values (p_user, v_day, p_kind, 1, 1)
  on conflict (user_id, day, kind) do update set used = u.used + 1, tries = u.tries + 1;

  return jsonb_build_object('ok', true, 'left', c_user_limit - v_used - 1, 'resets_at', v_resets);
end;
$$;

-- A try that gave the person nothing doesn't count against them.
create or replace function public.ai_give_back(p_user uuid, p_kind text)
returns void
language sql
set search_path = ''
as $$
  update public.ai_usage set used = greatest(used - 1, 0)
  where user_id = p_user and kind = p_kind
    and day = (now() at time zone 'America/Los_Angeles')::date;
$$;

revoke execute on function public.ai_take(uuid, text) from public, anon, authenticated;
revoke execute on function public.ai_give_back(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, text) to service_role;
grant execute on function public.ai_give_back(uuid, text) to service_role;
