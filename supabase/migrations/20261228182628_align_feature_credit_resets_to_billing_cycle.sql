-- Included feature credits (not separately purchased platform-wallet credits) refresh
-- on the user's monthly subscription anniversary. Free accounts use the UTC calendar month.
create or replace function public.consume_user_credit(
  p_user_id uuid,
  p_feature text,
  p_cost integer,
  p_entitled boolean,
  p_free_monthly_allowance integer,
  p_usage_window_start timestamptz
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  credit_row public.credits%rowtype;
  remaining integer;
  window_start timestamptz := coalesce(p_usage_window_start, date_trunc('month', now()));
begin
  if p_cost is null or p_cost < 1 then raise exception 'Credit cost must be positive'; end if;
  if not p_entitled and coalesce(p_free_monthly_allowance, 0) < 1 then
    raise exception 'This feature is not included in the current plan';
  end if;
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then raise exception 'Account not found'; end if;

  select c.* into credit_row
  from public.credits as c
  where c.user_id = p_user_id and c.feature = p_feature
  for update;
  if not found then
    if coalesce(p_free_monthly_allowance, 0) < 1 then raise exception 'No credits left'; end if;
    insert into public.credits(user_id, feature, credits_remaining, credits_used, last_reset)
    values (p_user_id, p_feature, p_free_monthly_allowance, 0, window_start)
    returning * into credit_row;
  elsif p_free_monthly_allowance > 0 and (
    credit_row.last_reset is null
    or credit_row.last_reset < window_start
    or (not p_entitled and credit_row.credits_remaining > p_free_monthly_allowance)
  ) then
    update public.credits
    set credits_remaining = p_free_monthly_allowance, credits_used = 0, last_reset = window_start
    where id = credit_row.id
    returning * into credit_row;
  end if;

  if credit_row.credits_remaining < p_cost then raise exception 'No credits left'; end if;
  update public.credits
  set credits_remaining = credits_remaining - p_cost, credits_used = credits_used + p_cost
  where id = credit_row.id
  returning credits_remaining into remaining;
  return remaining;
end;
$$;
revoke all on function public.consume_user_credit(uuid, text, integer, boolean, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.consume_user_credit(uuid, text, integer, boolean, integer, timestamptz) to service_role;
