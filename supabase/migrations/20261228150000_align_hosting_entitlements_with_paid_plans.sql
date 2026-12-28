-- Preserve the Free and Standard 90-day trial while tying Pro, Business and Team hosting
-- to the verified prepaid subscription period. This is additive and does not alter
-- existing payment records or platform-credit balances.
create or replace function public.start_project_hosting_trial(
  p_project_id uuid,
  p_owner_user_id uuid,
  p_client_email text,
  p_trial_days integer,
  p_plan_key text,
  p_paid_until timestamptz
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hosting_id uuid;
  trial_start timestamptz := now();
  paid_hosting boolean := p_plan_key in ('pro', 'unlimited', 'team') and p_paid_until is not null and p_paid_until > now();
begin
  perform 1 from public.website_projects
  where id = p_project_id and owner_user_id = p_owner_user_id
  for update;
  if not found then raise exception 'Project not found'; end if;

  select id into hosting_id
  from public.hosting_subscriptions
  where website_project_id = p_project_id
  order by created_at desc
  limit 1
  for update;

  if hosting_id is not null then
    if paid_hosting then
      update public.hosting_subscriptions
      set plan = p_plan_key,
          status = 'active',
          starts_at = coalesce(starts_at, trial_start),
          ends_at = p_paid_until,
          next_renewal_at = p_paid_until,
          updated_at = now()
      where id = hosting_id;
    end if;
    return hosting_id;
  end if;

  if paid_hosting then
    insert into public.hosting_subscriptions(
      website_project_id, client_email, plan, status, starts_at, ends_at, next_renewal_at
    ) values (
      p_project_id, coalesce(nullif(trim(p_client_email), ''), 'unknown'), p_plan_key,
      'active', trial_start, p_paid_until, p_paid_until
    ) returning id into hosting_id;
  else
    insert into public.hosting_subscriptions(
      website_project_id, client_email, plan, status, starts_at, ends_at, next_renewal_at
    ) values (
      p_project_id, coalesce(nullif(trim(p_client_email), ''), 'unknown'), 'free_trial',
      'trial', trial_start,
      trial_start + make_interval(days => greatest(1, least(coalesce(p_trial_days, 90), 90))),
      trial_start + make_interval(days => greatest(1, least(coalesce(p_trial_days, 90), 90)))
    ) returning id into hosting_id;
  end if;
  return hosting_id;
end;
$$;

revoke all on function public.start_project_hosting_trial(uuid, uuid, text, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.start_project_hosting_trial(uuid, uuid, text, integer, text, timestamptz) to service_role;
