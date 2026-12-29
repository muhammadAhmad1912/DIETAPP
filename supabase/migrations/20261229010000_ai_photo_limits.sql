-- Photos and receipts get their own smaller daily limits inside the 10 a day.

create or replace function public.ai_take(p_user uuid, p_kind text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  c_user_limit constant int := 10;
  c_kind_limit constant int := case p_kind when 'photo' then 3 when 'receipt' then 2 else 10 end;
  c_user_tries constant int := 30;
  c_app_limit constant int := 450;
  v_day date := (now() at time zone 'America/Los_Angeles')::date;
  v_resets timestamptz := (v_day + 1)::timestamp at time zone 'America/Los_Angeles';
  v_app int;
  v_used int;
  v_kind int;
  v_tries int;
  v_left int;
begin
  perform pg_advisory_xact_lock(hashtext('ai_usage'));
  delete from public.ai_usage where day < v_day - 30;

  select coalesce(sum(tries), 0) into v_app from public.ai_usage where day = v_day;
  select coalesce(sum(used), 0), coalesce(sum(used) filter (where kind = p_kind), 0), coalesce(sum(tries), 0)
    into v_used, v_kind, v_tries
    from public.ai_usage where day = v_day and user_id = p_user;
  v_left := greatest(least(c_user_limit - v_used, c_kind_limit - v_kind), 0);

  if v_used >= c_user_limit or v_tries >= c_user_tries then
    return jsonb_build_object('ok', false, 'code', 'limit_user', 'left', 0, 'resets_at', v_resets);
  end if;
  if v_kind >= c_kind_limit then
    return jsonb_build_object('ok', false, 'code', 'limit_kind', 'left', 0, 'resets_at', v_resets);
  end if;
  if v_app >= c_app_limit then
    return jsonb_build_object('ok', false, 'code', 'limit_app', 'left', v_left, 'resets_at', v_resets);
  end if;

  insert into public.ai_usage as u (user_id, day, kind, used, tries)
  values (p_user, v_day, p_kind, 1, 1)
  on conflict (user_id, day, kind) do update set used = u.used + 1, tries = u.tries + 1;

  return jsonb_build_object('ok', true, 'left', v_left - 1, 'resets_at', v_resets);
end;
$$;

revoke execute on function public.ai_take(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, text) to service_role;
