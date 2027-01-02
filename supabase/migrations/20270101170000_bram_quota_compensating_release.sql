-- Compensating release for a Bram message reservation when a request fails before useful work.
create or replace function public.release_bram_message_quota(
  p_user_id uuid,
  p_window_start timestamptz
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_released boolean := false;
begin
  if p_user_id is null or p_window_start is null then
    raise exception 'Invalid Bram quota release parameters';
  end if;
  update public.bram_message_quota_usage
    set used = greatest(used - 1, 0), updated_at = clock_timestamp()
    where user_id = p_user_id and window_start = p_window_start and used > 0;
  v_released := found;
  return v_released;
end;
$$;

revoke all on function public.release_bram_message_quota(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.release_bram_message_quota(uuid, timestamptz) to service_role;

notify pgrst, 'reload schema';
