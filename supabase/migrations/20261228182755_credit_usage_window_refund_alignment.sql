-- Enforce monthly allowances from the usage ledger and make legacy image refunds
-- reverse the usage event in the same billing window as the original generation job.

create or replace function public.consume_user_credit(
  p_user_id uuid,
  p_feature text,
  p_cost integer,
  p_free_monthly_allowance integer,
  p_usage_window_start timestamptz,
  p_entitled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  credit_row public.credits%rowtype;
  remaining integer;
  used integer := 0;
  allowance integer := greatest(coalesce(p_free_monthly_allowance, 0), 0);
  window_start timestamptz := coalesce(p_usage_window_start, date_trunc('month', now()));
begin
  if p_user_id is null or nullif(btrim(p_feature), '') is null then
    raise exception 'Invalid credit account';
  end if;
  if p_cost is null or p_cost < 1 then
    raise exception 'Credit cost must be positive';
  end if;
  if auth.uid() is distinct from p_user_id
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'Not authorized to consume credits for this account';
  end if;

  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Account not found';
  end if;

  if not coalesce(p_entitled, false) and allowance < 1 then
    return jsonb_build_object(
      'consumed', false, 'not_entitled', true, 'monthly_limit_reached', false,
      'remaining', 0, 'used', 0, 'allowance', allowance
    );
  end if;

  insert into public.credits(user_id, feature, credits_remaining, credits_used, last_reset)
  values (p_user_id, p_feature, allowance, 0, window_start)
  on conflict (user_id, feature) do nothing;

  select c.* into credit_row
  from public.credits as c
  where c.user_id = p_user_id and c.feature = p_feature
  for update;

  if allowance > 0 then
    if credit_row.last_reset is null or credit_row.last_reset < window_start then
      update public.credits
      set credits_remaining = allowance, credits_used = 0, last_reset = window_start
      where id = credit_row.id
      returning * into credit_row;
    end if;

    select greatest(0, coalesce(sum(u.credits_used), 0))::integer
      into used
    from public.ai_usage as u
    where u.user_id = p_user_id
      and u.feature = p_feature
      and u.created_at >= window_start;

    if used + p_cost > allowance then
      remaining := greatest(allowance - used, 0);
      update public.credits
      set credits_remaining = remaining, credits_used = used, last_reset = window_start
      where id = credit_row.id;
      return jsonb_build_object(
        'consumed', false, 'not_entitled', false, 'monthly_limit_reached', true,
        'remaining', remaining, 'used', used, 'allowance', allowance
      );
    end if;

    remaining := allowance - used - p_cost;
    used := used + p_cost;
    update public.credits
    set credits_remaining = remaining, credits_used = used, last_reset = window_start
    where id = credit_row.id;
  else
    if coalesce(credit_row.credits_remaining, 0) < p_cost then
      return jsonb_build_object(
        'consumed', false, 'not_entitled', false, 'monthly_limit_reached', false,
        'remaining', coalesce(credit_row.credits_remaining, 0),
        'used', coalesce(credit_row.credits_used, 0), 'allowance', allowance
      );
    end if;
    remaining := credit_row.credits_remaining - p_cost;
    used := coalesce(credit_row.credits_used, 0) + p_cost;
    update public.credits
    set credits_remaining = remaining, credits_used = used
    where id = credit_row.id;
  end if;

  insert into public.ai_usage(
    user_id, feature, model, prompt_tokens, completion_tokens, total_tokens,
    credits_used, metadata
  ) values (
    p_user_id, p_feature, null, 0, 0, 0, p_cost,
    jsonb_build_object('source', 'credit_consumption', 'usage_window_start', window_start)
  );

  return jsonb_build_object(
    'consumed', true, 'not_entitled', false, 'monthly_limit_reached', false,
    'remaining', remaining, 'used', used, 'allowance', allowance
  );
end;
$$;

create or replace function public.refund_user_feature_credit(
  p_user_id uuid,
  p_feature text,
  p_job_id uuid,
  p_cost integer
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  remaining integer;
  job_created_at timestamptz;
  credit_row public.credits%rowtype;
begin
  if p_cost is null or p_cost < 1 then
    raise exception 'Refund cost must be positive';
  end if;
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then raise exception 'Account not found'; end if;

  select g.created_at into job_created_at
  from public.generation_jobs as g
  where g.id = p_job_id and g.user_id = p_user_id;
  if job_created_at is null then raise exception 'Generation job not found'; end if;

  select c.* into credit_row
  from public.credits as c
  where c.user_id = p_user_id and c.feature = p_feature
  for update;
  if not found then raise exception 'Feature credit account not found'; end if;

  if exists (
    select 1 from public.legacy_credit_refunds
    where user_id = p_user_id and job_id = p_job_id
  ) then
    return coalesce(credit_row.credits_remaining, 0);
  end if;

  insert into public.legacy_credit_refunds(user_id, feature, job_id, amount)
  values (p_user_id, p_feature, p_job_id, p_cost);

  -- Do not carry an expired monthly allowance into a later billing cycle.
  if credit_row.last_reset is not null and credit_row.last_reset <= job_created_at then
    update public.credits
    set credits_remaining = credits_remaining + p_cost,
        credits_used = greatest(0, credits_used - p_cost)
    where id = credit_row.id
    returning credits_remaining into remaining;
  else
    remaining := coalesce(credit_row.credits_remaining, 0);
  end if;

  -- Place the compensating ledger row in the original job's billing window.
  insert into public.ai_usage(
    user_id, feature, model, prompt_tokens, completion_tokens, total_tokens,
    credits_used, metadata, created_at
  ) values (
    p_user_id, p_feature, null, 0, 0, 0, -p_cost,
    jsonb_build_object('source', 'credit_refund', 'job_id', p_job_id),
    job_created_at
  );

  return remaining;
end;
$$;

-- Backfill compensating usage rows for refunds created before this migration.
insert into public.ai_usage(
  user_id, feature, model, prompt_tokens, completion_tokens, total_tokens,
  credits_used, metadata, created_at
)
select
  r.user_id, r.feature, null, 0, 0, 0, -r.amount,
  jsonb_build_object('source', 'credit_refund', 'job_id', r.job_id),
  g.created_at
from public.legacy_credit_refunds as r
join public.generation_jobs as g
  on g.id = r.job_id and g.user_id = r.user_id
where not exists (
  select 1 from public.ai_usage as u
  where u.user_id = r.user_id
    and u.feature = r.feature
    and u.metadata ->> 'source' = 'credit_refund'
    and u.metadata ->> 'job_id' = r.job_id::text
);

revoke all on function public.consume_user_credit(uuid, text, integer, integer, timestamptz, boolean)
  from public, anon;
grant execute on function public.consume_user_credit(uuid, text, integer, integer, timestamptz, boolean)
  to authenticated, service_role;
revoke all on function public.refund_user_feature_credit(uuid, text, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.refund_user_feature_credit(uuid, text, uuid, integer)
  to service_role;

notify pgrst, 'reload schema';
