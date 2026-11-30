-- Centralize project quota enforcement across workspace, API, import and Bram creation paths.
create or replace function public.create_project_with_limit_v2(
  p_actor_user_id uuid,
  p_organization_id uuid,
  p_project_name text,
  p_project_type text,
  p_files jsonb,
  p_project_limit integer
) returns setof public.projects
language plpgsql
security definer
set search_path = public
as $$
declare
  organization_owner uuid;
  current_count integer;
begin
  if p_actor_user_id is null
     or p_project_name is null or length(trim(p_project_name)) not between 1 and 120
     or p_project_type not in ('website','web_app','saas','mobile_app','game')
     or p_files is null or jsonb_typeof(p_files) <> 'object'
     or octet_length(p_files::text) > 25000000
     or p_project_limit is null or p_project_limit < 1 then
    raise exception 'invalid_project_request';
  end if;

  if p_organization_id is null then
    perform 1 from public.profiles where id = p_actor_user_id for update;
    if not found then raise exception 'project_owner_not_found'; end if;
    select count(*) into current_count from public.projects
      where user_id = p_actor_user_id and organization_id is null;
  else
    select owner_user_id into organization_owner
      from public.organizations where id = p_organization_id for update;
    if not found then raise exception 'organization_not_found'; end if;
    if organization_owner <> p_actor_user_id and not public.is_owner(p_actor_user_id) and not exists (
      select 1 from public.organization_members
      where organization_id = p_organization_id and user_id = p_actor_user_id
        and upper(role) in ('OWNER','ADMIN','DEVELOPER')
    ) then
      raise exception 'organization_write_access_required';
    end if;
    select count(*) into current_count from public.projects where organization_id = p_organization_id;
  end if;

  if current_count >= p_project_limit then raise exception 'project_limit_reached'; end if;

  return query
    insert into public.projects (user_id, organization_id, project_name, type, status, progress, files)
    values (p_actor_user_id, p_organization_id, trim(p_project_name), p_project_type, 'draft', 0, p_files)
    returning *;
end;
$$;

revoke all on function public.create_project_with_limit_v2(uuid,uuid,text,text,jsonb,integer) from public, anon, authenticated;
grant execute on function public.create_project_with_limit_v2(uuid,uuid,text,text,jsonb,integer) to service_role;
