-- Make feature-credit consumption match the backend RPC contract and enforce monthly
-- allowances atomically. Existing credits and ai_usage tables remain the source of truth.
drop function if exists public.consume_user_credit(uuid, text, integer, boolean, integer);
drop function if exists public.consume_user_credit(uuid, text, integer, boolean, integer, timestamptz);
drop function if exists public.consume_user_credit(uuid, text, integer, integer, timestamptz, boolean);

create function public.consume_user_credit(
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
  used integer;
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

  -- Serialize all feature-credit operations for this user, including concurrent
  -- requests that arrive before the credits row has been created.
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Account not found';
  end if;

  if not coalesce(p_entitled, false) and allowance < 1 then
    return jsonb_build_object(
      'consumed', false,
      'not_entitled', true,
      'monthly_limit_reached', false,
      'remaining', 0,
      'used', 0,
      'allowance', allowance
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
      set credits_remaining = allowance,
          credits_used = 0,
          last_reset = window_start
      where id = credit_row.id
      returning * into credit_row;
    end if;

    used := greatest(coalesce(credit_row.credits_used, 0), 0);
    if used + p_cost > allowance or coalesce(credit_row.credits_remaining, 0) < p_cost then
      remaining := greatest(allowance - used, 0);
      update public.credits
      set credits_remaining = remaining,
          credits_used = used,
          last_reset = window_start
      where id = credit_row.id;
      return jsonb_build_object(
        'consumed', false,
        'not_entitled', false,
        'monthly_limit_reached', true,
        'remaining', remaining,
        'used', used,
        'allowance', allowance
      );
    end if;
    remaining := allowance - used - p_cost;
    update public.credits
    set credits_remaining = remaining,
        credits_used = used + p_cost,
        last_reset = window_start
    where id = credit_row.id;
    used := used + p_cost;
  else
    if coalesce(credit_row.credits_remaining, 0) < p_cost then
      return jsonb_build_object(
        'consumed', false,
        'not_entitled', false,
        'monthly_limit_reached', false,
        'remaining', coalesce(credit_row.credits_remaining, 0),
        'used', coalesce(credit_row.credits_used, 0),
        'allowance', allowance
      );
    end if;
    remaining := credit_row.credits_remaining - p_cost;
    used := coalesce(credit_row.credits_used, 0) + p_cost;
    update public.credits
    set credits_remaining = remaining,
        credits_used = used
    where id = credit_row.id;
  end if;

  -- Keep the analytics ledger in the same transaction as the credit mutation.
  insert into public.ai_usage(
    user_id, feature, model, prompt_tokens, completion_tokens, total_tokens,
    credits_used, metadata
  ) values (
    p_user_id, p_feature, null, 0, 0, 0, p_cost,
    jsonb_build_object('source', 'credit_consumption', 'usage_window_start', window_start)
  );

  return jsonb_build_object(
    'consumed', true,
    'not_entitled', false,
    'monthly_limit_reached', false,
    'remaining', remaining,
    'used', used,
    'allowance', allowance
  );
end;
$$;

revoke all on function public.consume_user_credit(uuid, text, integer, integer, timestamptz, boolean)
  from public, anon;
grant execute on function public.consume_user_credit(uuid, text, integer, integer, timestamptz, boolean)
  to authenticated, service_role;

notify pgrst, 'reload schema';
