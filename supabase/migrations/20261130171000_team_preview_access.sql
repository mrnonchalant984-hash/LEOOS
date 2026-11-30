-- Allow authorized Team members to create their own preview jobs for shared projects.
create or replace function public.create_cloudflare_preview_job(
  p_user_id uuid,
  p_project_id uuid,
  p_static_files jsonb,
  p_monthly_limit integer
) returns public.cloudflare_preview_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  project_row public.projects%rowtype;
  organization_owner uuid;
  user_preview_count integer;
  user_build_count integer;
  account_preview_count integer;
  created_job public.cloudflare_preview_jobs%rowtype;
begin
  if p_user_id is null or p_project_id is null or p_static_files is null
      or p_monthly_limit is null or p_monthly_limit < 1
      or jsonb_typeof(p_static_files) <> 'object'
      or octet_length(p_static_files::text) > 4000000 then
    raise exception 'preview_invalid_request' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('cloudflare-preview-usage'));
  select * into project_row from public.projects where id = p_project_id for update;
  if not found then raise exception 'preview_project_not_found' using errcode = 'P0002'; end if;

  if project_row.organization_id is null then
    if project_row.user_id <> p_user_id then raise exception 'preview_project_not_found' using errcode = 'P0002'; end if;
  else
    select owner_user_id into organization_owner from public.organizations where id = project_row.organization_id;
    if not found then raise exception 'preview_project_not_found' using errcode = 'P0002'; end if;
    if p_user_id <> organization_owner and not exists (
      select 1 from public.organization_members
      where organization_id = project_row.organization_id and user_id = p_user_id
        and upper(role) in ('OWNER','ADMIN','DEVELOPER')
    ) then
      raise exception 'preview_project_not_found' using errcode = 'P0002';
    end if;
    if not (
      exists (
        select 1 from public.subscriptions s
        where s.user_id = organization_owner and s.plan = 'team' and s.status = 'active'
          and coalesce(s.current_period_end, s.ends_at) is null
             or (s.user_id = organization_owner and s.plan = 'team' and s.status = 'active'
                 and coalesce(s.current_period_end, s.ends_at) > now())
      )
      or exists (
        select 1 from public.owner_plan_entitlement_overrides o
        where o.user_id = organization_owner and o.plan_key = 'team'
          and o.revoked_at is null and o.starts_at <= now()
          and (o.expires_at is null or o.expires_at > now())
      )
    ) then
      raise exception 'preview_team_plan_inactive' using errcode = 'P0001';
    end if;
  end if;

  if exists (
    select 1 from public.cloudflare_preview_jobs
    where project_id = p_project_id and status in ('queued','running')
  ) then
    raise exception 'preview_job_active' using errcode = 'P0001';
  end if;

  select count(*) into user_preview_count from public.cloudflare_preview_jobs
    where user_id = p_user_id and created_at >= now() - interval '24 hours';
  if user_preview_count >= 3 then
    raise exception 'preview_user_daily_limit' using errcode = 'P0001';
  end if;

  select count(*) into user_build_count from (
    select id from public.project_builds
      where owner_user_id = p_user_id
        and created_at >= date_trunc('month', now())
        and status in ('building','testing','deploying','live')
    union all
    select id from public.cloudflare_preview_jobs
      where user_id = p_user_id and created_at >= date_trunc('month', now())
  ) monthly_builds;
  if user_build_count >= p_monthly_limit then
    raise exception 'preview_user_monthly_limit' using errcode = 'P0001';
  end if;

  select count(*) into account_preview_count from public.cloudflare_preview_jobs
    where created_at >= now() - interval '30 days';
  if account_preview_count >= 400 then
    raise exception 'preview_account_monthly_limit' using errcode = 'P0001';
  end if;

  delete from public.cloudflare_preview_jobs
    where status in ('deployed','failed') and created_at < now() - interval '30 days';

  insert into public.cloudflare_preview_jobs(project_id, user_id, branch_name, static_files)
    values (
      p_project_id,
      p_user_id,
      'braverton-preview-' || replace(p_project_id::text, '-', ''),
      p_static_files
    )
    returning * into created_job;
  return created_job;
end;
$$;
revoke all on function public.create_cloudflare_preview_job(uuid,uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.create_cloudflare_preview_job(uuid,uuid,jsonb,integer) to service_role;
