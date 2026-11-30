-- Secure, seat-reserving invitations for new Braverton customer accounts.
alter table public.organization_invitations
  add column if not exists token_hash text;

create unique index if not exists organization_invitations_token_hash_uidx
  on public.organization_invitations(token_hash)
  where token_hash is not null;

create or replace function public.create_team_invitation(
  p_organization_id uuid,
  p_actor_user_id uuid,
  p_email text,
  p_role text,
  p_token_hash text,
  p_seat_limit integer
) returns table(invitation_id uuid, invite_email text, invite_role text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  organization_owner uuid;
  current_seats integer;
  pending_seats integer;
  existing_invitation uuid;
  created_invitation public.organization_invitations%rowtype;
begin
  if p_organization_id is null or p_actor_user_id is null
     or p_email is null or length(p_email) not between 5 and 254
     or p_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
     or p_role not in ('ADMIN','DEVELOPER','VIEWER')
     or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
     or p_seat_limit is null or p_seat_limit < 1 then
    raise exception 'invalid_team_invitation_request';
  end if;

  select owner_user_id into organization_owner
    from public.organizations where id = p_organization_id for update;
  if not found then raise exception 'organization_not_found'; end if;
  if organization_owner <> p_actor_user_id and not public.is_owner(p_actor_user_id) then raise exception 'organization_owner_required'; end if;
  if not public.is_owner(p_actor_user_id) and not (
    exists (
      select 1 from public.subscriptions s
      where s.user_id = organization_owner and s.plan = 'team' and s.status = 'active'
        and (coalesce(s.current_period_end, s.ends_at) is null
             or coalesce(s.current_period_end, s.ends_at) > now())
    )
    or exists (
      select 1 from public.owner_plan_entitlement_overrides o
      where o.user_id = organization_owner and o.plan_key = 'team'
        and o.revoked_at is null and o.starts_at <= now()
        and (o.expires_at is null or o.expires_at > now())
    )
  ) then raise exception 'team_plan_inactive'; end if;

  if exists (
    select 1 from public.organization_members m
    join public.profiles p on p.id = m.user_id
    where m.organization_id = p_organization_id and lower(p.email) = lower(p_email)
  ) then raise exception 'team_invitee_already_member'; end if;

  select id into existing_invitation from public.organization_invitations
    where organization_id = p_organization_id and lower(email) = lower(p_email)
      and accepted_at is null and expires_at > now()
    for update;

  if existing_invitation is null then
    select count(*) into current_seats from public.organization_members
      where organization_id = p_organization_id;
    select count(*) into pending_seats from public.organization_invitations
      where organization_id = p_organization_id and accepted_at is null and expires_at > now();
    if current_seats + pending_seats >= p_seat_limit then raise exception 'team_seat_limit_reached'; end if;
  end if;

  insert into public.organization_invitations
    (organization_id,email,role,invited_by,expires_at,accepted_at,token_hash)
  values
    (p_organization_id,lower(p_email),p_role,p_actor_user_id,now() + interval '7 days',null,p_token_hash)
  on conflict (organization_id,email) do update set
    role = excluded.role,
    invited_by = excluded.invited_by,
    expires_at = excluded.expires_at,
    accepted_at = null,
    token_hash = excluded.token_hash
  returning * into created_invitation;

  return query select created_invitation.id, created_invitation.email, created_invitation.role, created_invitation.expires_at;
end;
$$;

revoke all on function public.create_team_invitation(uuid,uuid,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.create_team_invitation(uuid,uuid,text,text,text,integer) to service_role;

create or replace function public.accept_team_invitation(
  p_user_id uuid,
  p_token_hash text
) returns table(organization_id uuid, role text)
language plpgsql
security definer
set search_path = public
as $$
declare
  invitation_row public.organization_invitations%rowtype;
  organization_owner uuid;
  user_email text;
  target_organization_id uuid;
  current_seats integer;
begin
  if p_user_id is null or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_invitation_token';
  end if;

  select i.organization_id into target_organization_id
    from public.organization_invitations i
    where i.token_hash = p_token_hash and i.accepted_at is null and i.expires_at > now();
  if not found then raise exception 'invitation_invalid_or_expired'; end if;

  perform 1 from public.organizations o where o.id = target_organization_id for update;
  select * into invitation_row from public.organization_invitations i
    where i.organization_id = target_organization_id and i.token_hash = p_token_hash
      and i.accepted_at is null and i.expires_at > now()
    for update;
  if not found then raise exception 'invitation_invalid_or_expired'; end if;

  select o.owner_user_id into organization_owner
    from public.organizations o where o.id = target_organization_id;
  select lower(p.email) into user_email from public.profiles p where p.id = p_user_id;
  if user_email is null or user_email <> lower(invitation_row.email) then
    raise exception 'invitation_email_mismatch';
  end if;

  if not public.is_owner(p_user_id) and not (
    exists (
      select 1 from public.subscriptions s
      where s.user_id = organization_owner and s.plan = 'team' and s.status = 'active'
        and (coalesce(s.current_period_end, s.ends_at) is null
             or coalesce(s.current_period_end, s.ends_at) > now())
    )
    or exists (
      select 1 from public.owner_plan_entitlement_overrides o
      where o.user_id = organization_owner and o.plan_key = 'team'
        and o.revoked_at is null and o.starts_at <= now()
        and (o.expires_at is null or o.expires_at > now())
    )
  ) then raise exception 'team_plan_inactive'; end if;

  select count(*) into current_seats from public.organization_members m
    where m.organization_id = target_organization_id;
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id = target_organization_id and m.user_id = p_user_id
  ) and current_seats >= 5 then
    raise exception 'team_seat_limit_reached';
  end if;

  insert into public.organization_members (organization_id,user_id,role)
    values (target_organization_id,p_user_id,invitation_row.role)
    on conflict (organization_id,user_id) do update set role = excluded.role;
  update public.organization_invitations set accepted_at = now(), token_hash = null
    where id = invitation_row.id;

  return query select target_organization_id, invitation_row.role;
end;
$$;
revoke all on function public.accept_team_invitation(uuid,text) from public, anon, authenticated;
grant execute on function public.accept_team_invitation(uuid,text) to service_role;
