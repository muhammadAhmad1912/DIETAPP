-- Security hardening (advisor warnings 0011, 0028, 0029).
-- 1. set_updated_at: pin search_path so it can't be tricked into using
--    look-alike objects from another schema.
-- 2. handle_new_user: only the signup trigger should run it; nobody may
--    call it through the API.

alter function public.set_updated_at() set search_path = '';

revoke execute on function public.handle_new_user() from public, anon, authenticated;
alter function public.handle_new_user() set search_path = public;
