-- Temporarily disable founder-configured AI spend hard stops before paid launch.
-- Provider usage continues to be priced and recorded in the reservation ledger.
update public.platform_spend_controls
set enabled = false,
    hard_stop = false,
    updated_at = now()
where id = 1;

-- Keep the atomic usage ledger and verified model pricing, but enforce budget
-- thresholds only when the founder explicitly enables spend controls again.
create or replace function public.reserve_platform_spend(
  p_request_id text,
  p_provider text,
  p_model text,
  p_feature text,
  p_input_tokens integer,
  p_output_tokens integer
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_policy public.platform_spend_controls%rowtype;
  v_price public.ai_model_pricing%rowtype;
  v_existing public.platform_spend_reservations%rowtype;
  v_estimate numeric(14,6);
  v_month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  v_day_start timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v_month_used numeric(14,6);
  v_day_used numeric(14,6);
  v_id uuid;
  v_warning boolean := false;
begin
  if coalesce(length(trim(p_request_id)), 0) < 8 or length(p_request_id) > 160 then
    return jsonb_build_object('allowed', false, 'code', 'invalid_request_id');
  end if;

  perform pg_advisory_xact_lock(hashtext('braverton-platform-spend'));

  select * into v_existing
  from public.platform_spend_reservations
  where request_id = p_request_id;
  if found then
    if v_existing.status = 'reserved' then
      return jsonb_build_object('allowed', true, 'reservation_id', v_existing.id, 'estimated_usd', v_existing.estimated_usd, 'idempotent', true);
    end if;
    return jsonb_build_object('allowed', false, 'code', 'request_already_settled');
  end if;

  update public.platform_spend_reservations
  set status = 'uncertain', actual_usd = estimated_usd, settled_at = now()
  where status = 'reserved' and expires_at < now();
  if found then
    insert into public.platform_spend_events(event_type, reason, details)
    values ('uncertain', 'Reservation expired before settlement; conservatively charged at its estimate.', jsonb_build_object('count', 1));
  end if;

  select * into v_policy from public.platform_spend_controls where id = 1 for update;
  if not found then
    insert into public.platform_spend_events(request_id, event_type, reason, details)
    values (p_request_id, 'blocked', 'Spend-control policy row is missing.', jsonb_build_object('feature', p_feature, 'model', p_model));
    return jsonb_build_object('allowed', false, 'code', 'spend_controls_unconfigured');
  end if;

  select * into v_price
  from public.ai_model_pricing
  where provider = p_provider
    and model = p_model
    and service_tier in ('paid','free')
    and active = true
    and effective_at <= now()
    and (effective_until is null or effective_until > now())
  order by effective_at desc, case service_tier when 'paid' then 0 else 1 end
  limit 1;

  if not found then
    insert into public.platform_spend_events(request_id, event_type, reason, details)
    values (p_request_id, 'blocked', 'No verified active model price exists for this provider/model.', jsonb_build_object('provider', p_provider, 'model', p_model, 'feature', p_feature));
    return jsonb_build_object('allowed', false, 'code', 'model_pricing_missing');
  end if;

  v_estimate := round((
    greatest(coalesce(p_input_tokens, 0), 0)::numeric * v_price.input_usd_per_million +
    greatest(coalesce(p_output_tokens, 0), 0)::numeric * v_price.output_usd_per_million
  ) / 1000000 * 1.25, 6);

  if v_policy.enabled and v_policy.per_request_budget_usd is not null and v_estimate > v_policy.per_request_budget_usd then
    insert into public.platform_spend_events(request_id, event_type, reason, details)
    values (p_request_id, 'blocked', 'Estimated request cost exceeds the configured per-request limit.', jsonb_build_object('estimated_usd', v_estimate, 'per_request_budget_usd', v_policy.per_request_budget_usd));
    return jsonb_build_object('allowed', false, 'code', 'per_request_limit', 'estimated_usd', v_estimate);
  end if;

  select coalesce(sum(coalesce(actual_usd, estimated_usd)), 0) into v_month_used
  from public.platform_spend_reservations
  where created_at >= v_month_start and status in ('reserved','settled','estimated_failed','uncertain');

  select coalesce(sum(coalesce(actual_usd, estimated_usd)), 0) into v_day_used
  from public.platform_spend_reservations
  where created_at >= v_day_start and status in ('reserved','settled','estimated_failed','uncertain');

  if v_policy.enabled and v_policy.monthly_budget_usd is not null and v_month_used + v_estimate > v_policy.monthly_budget_usd then
    insert into public.platform_spend_events(request_id, event_type, reason, details)
    values (p_request_id, 'blocked', 'Monthly platform AI spend limit reached.', jsonb_build_object('month_used_usd', v_month_used, 'estimate_usd', v_estimate, 'budget_usd', v_policy.monthly_budget_usd));
    return jsonb_build_object('allowed', false, 'code', 'monthly_budget_exceeded', 'month_used_usd', v_month_used, 'budget_usd', v_policy.monthly_budget_usd);
  end if;

  if v_policy.enabled and v_policy.daily_budget_usd is not null and v_day_used + v_estimate > v_policy.daily_budget_usd then
    insert into public.platform_spend_events(request_id, event_type, reason, details)
    values (p_request_id, 'blocked', 'Daily platform AI spend limit reached.', jsonb_build_object('day_used_usd', v_day_used, 'estimate_usd', v_estimate, 'budget_usd', v_policy.daily_budget_usd));
    return jsonb_build_object('allowed', false, 'code', 'daily_budget_exceeded', 'day_used_usd', v_day_used, 'budget_usd', v_policy.daily_budget_usd);
  end if;

  insert into public.platform_spend_reservations(
    request_id, provider, model, feature, input_tokens, output_tokens,
    input_usd_per_million, output_usd_per_million, estimated_usd
  ) values (
    p_request_id, p_provider, p_model, p_feature,
    greatest(coalesce(p_input_tokens, 0), 0), greatest(coalesce(p_output_tokens, 0), 0),
    v_price.input_usd_per_million, v_price.output_usd_per_million, v_estimate
  ) returning id into v_id;

  insert into public.platform_spend_events(request_id, event_type, details)
  values (p_request_id, 'reserved', jsonb_build_object('reservation_id', v_id, 'estimated_usd', v_estimate, 'provider', p_provider, 'model', p_model));

  v_warning := v_policy.enabled and (
    (v_policy.monthly_budget_usd is not null and (v_month_used + v_estimate) >= v_policy.monthly_budget_usd * (v_policy.warning_threshold_pct::numeric / 100))
    or (v_policy.daily_budget_usd is not null and (v_day_used + v_estimate) >= v_policy.daily_budget_usd * (v_policy.warning_threshold_pct::numeric / 100))
  );
  if v_warning then
    insert into public.platform_spend_events(request_id, event_type, reason, details)
    values (p_request_id, 'warning', 'Platform AI spend reached the configured warning threshold.', jsonb_build_object('month_used_usd', v_month_used + v_estimate, 'day_used_usd', v_day_used + v_estimate, 'warning_threshold_pct', v_policy.warning_threshold_pct));
  end if;

  return jsonb_build_object('allowed', true, 'reservation_id', v_id, 'estimated_usd', v_estimate, 'warning', v_warning);
end;
$$;

create or replace function public.settle_platform_spend(
  p_reservation_id uuid,
  p_input_tokens integer default null,
  p_output_tokens integer default null,
  p_provider_success boolean default true
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_row public.platform_spend_reservations%rowtype;
  v_actual numeric(14,6);
  v_status text;
begin
  select * into v_row from public.platform_spend_reservations where id = p_reservation_id for update;
  if not found then return false; end if;
  if v_row.status <> 'reserved' then return true; end if;

  if p_provider_success and p_input_tokens is not null and p_output_tokens is not null then
    v_actual := round((
      greatest(p_input_tokens, 0)::numeric * v_row.input_usd_per_million +
      greatest(p_output_tokens, 0)::numeric * v_row.output_usd_per_million
    ) / 1000000, 6);
    v_status := 'settled';
  else
    -- If provider outcome is uncertain, retain the conservative reservation estimate.
    v_actual := v_row.estimated_usd;
    v_status := 'estimated_failed';
  end if;

  update public.platform_spend_reservations
  set actual_usd = v_actual, status = v_status, settled_at = now(), expires_at = now()
  where id = p_reservation_id;

  insert into public.platform_spend_events(request_id, event_type, reason, details)
  values (v_row.request_id, v_status, case when v_status = 'estimated_failed' then 'Provider outcome was uncertain; estimate retained against budget.' else null end,
    jsonb_build_object('reservation_id', p_reservation_id, 'actual_usd', v_actual, 'estimated_usd', v_row.estimated_usd));

  return true;
end;
$$;

revoke all on function public.reserve_platform_spend(text,text,text,text,integer,integer) from public, anon, authenticated;
revoke all on function public.settle_platform_spend(uuid,integer,integer,boolean) from public, anon, authenticated;
grant execute on function public.reserve_platform_spend(text,text,text,text,integer,integer) to service_role;
grant execute on function public.settle_platform_spend(uuid,integer,integer,boolean) to service_role;
