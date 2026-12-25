-- Harden exposed security-definer functions while preserving the owner checks used by RLS.
alter function public.set_updated_at() set search_path = pg_catalog, public;

revoke all on function public.consume_api_rate_limit(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(uuid, integer, integer) to service_role;

-- This function is invoked by the auth.users trigger, not by clients directly.
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Keep the RLS helper callable by signed-in policies, but move privileged lookup into a non-PostgREST schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create or replace function private.is_owner(uid uuid)
returns boolean
language sql
security definer
set search_path = pg_catalog, public
stable
as $$
  select uid is not null
    and uid = auth.uid()
    and exists (
      select 1
      from public.profiles
      where id = auth.uid()
        and role = 'owner'
        and lower(email) = lower('leonardudoh5@gmail.com')
    );
$$;

revoke all on function private.is_owner(uuid) from public, anon;
grant execute on function private.is_owner(uuid) to authenticated, service_role;

create or replace function public.is_owner(uid uuid)
returns boolean
language sql
security invoker
set search_path = pg_catalog, public, private
stable
as $$
  select case when auth.role() = 'service_role' then private.is_owner(uid) when uid = auth.uid() then private.is_owner(uid) else false end;
$$;

revoke all on function public.is_owner(uuid) from public, anon;
grant execute on function public.is_owner(uuid) to authenticated, service_role;

comment on function public.is_owner(uuid) is 'RLS-safe invoker wrapper; private.is_owner only returns true for the current authenticated owner.';
