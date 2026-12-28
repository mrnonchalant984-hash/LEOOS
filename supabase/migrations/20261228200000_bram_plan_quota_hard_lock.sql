-- Atomic plan-wide Bram message quotas shared by Auto, Lite, Fast, Pro, and build/chat requests.
-- The active plan is resolved server-side from profiles/subscriptions before this RPC is called.
create table if not exists public.bram_message_quota_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_key text not null check (plan_key in ('free','standard','pro','business','team')),
  window_start timestamptz not null,
  window_end timestamptz not null,
  used integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, window_start),
  check (window_end > window_start)
);

create index if not exists bram_message_quota_usage_window_end_idx
  on public.bram_message_quota_usage(window_end);

alter table public.bram_message_quota_usage enable row level security;
revoke all on table public.bram_message_quota_usage from public, anon, authenticated;
grant all on table public.bram_message_quota_usage to service_role;

create or replace function public.consume_bram_message_quota(
  p_user_id uuid,
  p_plan text,
  p_window_start timestamptz,
  p_window_end timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_used integer;
  v_reset_window text;
  v_upgrade text;
begin
  if p_user_id is null or p_plan is null or p_plan not in ('free','standard','pro','business','team')
     or p_window_start is null or p_window_end is null or p_window_end <= p_window_start then
    raise exception 'Invalid Bram quota parameters';
  end if;

  v_limit := case p_plan
    when 'free' then 10
    when 'standard' then 500
    when 'pro' then 1500
    when 'business' then 5000
    when 'team' then 3000
  end;
  v_reset_window := case when p_plan = 'free' then 'daily' else 'monthly' end;
  v_upgrade := case p_plan
    when 'free' then 'standard'
    when 'standard' then 'pro'
    when 'pro' then 'business'
    when 'business' then 'team'
    else null
  end;

  -- Serialize reservations for an account (and the owning account for Team seats).
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then raise exception 'Account not found'; end if;

  insert into public.bram_message_quota_usage(user_id, plan_key, window_start, window_end, used, updated_at)
  values (p_user_id, p_plan, p_window_start, p_window_end, 0, clock_timestamp())
  on conflict (user_id, window_start) do update
    set plan_key = excluded.plan_key,
        window_end = excluded.window_end,
        updated_at = clock_timestamp();

  select used into v_used
  from public.bram_message_quota_usage
  where user_id = p_user_id and window_start = p_window_start
  for update;

  if v_used >= v_limit then
    return jsonb_build_object(
      'allowed', false, 'plan', p_plan, 'limit', v_limit, 'used', v_used,
      'resetWindow', v_reset_window, 'resetsAt', p_window_end,
      'recommendedUpgrade', v_upgrade
    );
  end if;

  update public.bram_message_quota_usage
  set used = used + 1, updated_at = clock_timestamp()
  where user_id = p_user_id and window_start = p_window_start
  returning used into v_used;

  return jsonb_build_object(
    'allowed', true, 'plan', p_plan, 'limit', v_limit, 'used', v_used,
    'resetWindow', v_reset_window, 'resetsAt', p_window_end,
    'recommendedUpgrade', v_upgrade
  );
end;
$$;

revoke all on function public.consume_bram_message_quota(uuid, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.consume_bram_message_quota(uuid, text, timestamptz, timestamptz) to service_role;

notify pgrst, 'reload schema';
