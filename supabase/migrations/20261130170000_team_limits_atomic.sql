-- Serialize Team seat and project-capacity checks to prevent concurrent over-allocation.
create or replace function public.create_project_with_limit(
  p_actor_user_id uuid,
  p_organization_id uuid,
  p_project_name text,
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
  if p_actor_user_id is null or p_project_name is null or length(trim(p_project_name)) not between 1 and 120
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
    values (p_actor_user_id, p_organization_id, trim(p_project_name), 'web_app', 'draft', 0, '{}'::jsonb)
    returning *;
end;
$$;

revoke all on function public.create_project_with_limit(uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.create_project_with_limit(uuid,uuid,text,integer) to service_role;

create or replace function public.add_team_organization_member(
  p_organization_id uuid,
  p_actor_user_id uuid,
  p_member_user_id uuid,
  p_role text,
  p_seat_limit integer
) returns setof public.organization_members
language plpgsql
security definer
set search_path = public
as $$
declare
  organization_owner uuid;
  current_seats integer;
  pending_seats integer;
begin
  if p_organization_id is null or p_actor_user_id is null or p_member_user_id is null
     or p_role not in ('ADMIN','DEVELOPER','VIEWER')
     or p_seat_limit is null or p_seat_limit < 1 then
    raise exception 'invalid_team_member_request';
  end if;

  select owner_user_id into organization_owner
    from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'organization_not_found'; end if;
  if organization_owner <> p_actor_user_id then raise exception 'organization_owner_required'; end if;
  if p_member_user_id = organization_owner then raise exception 'organization_owner_is_already_a_seat'; end if;

  select count(*) into current_seats from public.organization_members
    where organization_id = p_organization_id;
  select count(*) into pending_seats from public.organization_invitations i
    where i.organization_id = p_organization_id and i.accepted_at is null and i.expires_at > now()
      and not exists (
        select 1 from public.profiles p
        join public.organization_members m on m.user_id = p.id
        where m.organization_id = p_organization_id and lower(p.email) = lower(i.email)
      );
  if not exists (
    select 1 from public.organization_members
    where organization_id = p_organization_id and user_id = p_member_user_id
  ) and current_seats + pending_seats >= p_seat_limit then
    raise exception 'team_seat_limit_reached';
  end if;

  return query
    insert into public.organization_members (organization_id, user_id, role)
    values (p_organization_id, p_member_user_id, p_role)
    on conflict (organization_id, user_id) do update set role = excluded.role
    returning *;
end;
$$;

revoke all on function public.add_team_organization_member(uuid,uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.add_team_organization_member(uuid,uuid,uuid,text,integer) to service_role;


create or replace function public.create_team_organization(
  p_owner_user_id uuid,
  p_name text,
  p_slug text
) returns setof public.organizations
language plpgsql
security definer
set search_path = public
as $$
declare
  created_organization public.organizations%rowtype;
begin
  if p_owner_user_id is null or p_name is null or length(trim(p_name)) not between 2 and 100
     or p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 60 then
    raise exception 'invalid_organization_request';
  end if;

  perform 1 from public.profiles where id = p_owner_user_id for update;
  if not found then raise exception 'organization_owner_not_found'; end if;
  if exists (select 1 from public.organizations where owner_user_id = p_owner_user_id) then
    raise exception 'team_organization_already_exists';
  end if;

  insert into public.organizations (name, slug, owner_user_id)
    values (trim(p_name), p_slug, p_owner_user_id)
    returning * into created_organization;

  insert into public.organization_members (organization_id, user_id, role)
    values (created_organization.id, p_owner_user_id, 'OWNER');

  return next created_organization;
  return;
end;
$$;

revoke all on function public.create_team_organization(uuid,text,text) from public, anon, authenticated;
grant execute on function public.create_team_organization(uuid,text,text) to service_role;
