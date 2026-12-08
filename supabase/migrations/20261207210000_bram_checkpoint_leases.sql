-- Serialize checkpoint resume attempts and make checkpoint writes lease-aware.
alter table public.bram_execution_checkpoints
  add column if not exists lease_token uuid,
  add column if not exists lease_expires_at timestamptz;

create or replace function public.claim_bram_execution_checkpoint(
  p_user_id uuid, p_session_id uuid, p_request_id text, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  update public.bram_execution_checkpoints
     set lease_token = p_lease_token,
         lease_expires_at = now() + interval '3 minutes',
         execution_id = p_lease_token,
         updated_at = now()
   where user_id = p_user_id and session_id = p_session_id and request_id = p_request_id
     and status = 'resumable'
     and (lease_token is null or lease_expires_at <= now() or lease_token = p_lease_token);
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

create or replace function public.save_bram_execution_checkpoint(
  p_user_id uuid, p_session_id uuid, p_request_id text, p_execution_id uuid,
  p_checkpoint_key text, p_checkpoint jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare saved_id uuid;
begin
  if p_checkpoint is null or jsonb_typeof(p_checkpoint) <> 'object'
     or pg_column_size(p_checkpoint) > 524288 then
    raise exception 'Invalid or oversized Bram checkpoint';
  end if;
  insert into public.bram_execution_checkpoints
    (user_id, session_id, request_id, execution_id, checkpoint_key, checkpoint, status, updated_at, lease_token, lease_expires_at)
  values
    (p_user_id, p_session_id, p_request_id, p_execution_id, p_checkpoint_key, p_checkpoint, 'resumable', now(), p_execution_id, now() + interval '3 minutes')
  on conflict (user_id, request_id, checkpoint_key) do update
    set checkpoint = excluded.checkpoint,
        execution_id = excluded.execution_id,
        status = 'resumable',
        updated_at = now(),
        lease_token = excluded.lease_token,
        lease_expires_at = now() + interval '3 minutes'
    where public.bram_execution_checkpoints.status <> 'consumed'
      and (public.bram_execution_checkpoints.lease_token is null
        or public.bram_execution_checkpoints.lease_expires_at <= now()
        or public.bram_execution_checkpoints.lease_token = p_execution_id)
  returning id into saved_id;
  return saved_id;
end;
$$;

create or replace function public.release_bram_execution_checkpoint(
  p_checkpoint_id uuid, p_user_id uuid, p_lease_token uuid, p_consume boolean
) returns boolean
language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  update public.bram_execution_checkpoints
     set status = case when p_consume then 'consumed' else 'resumable' end,
         consumed_at = case when p_consume then now() else null end,
         lease_token = null, lease_expires_at = null, updated_at = now()
   where id = p_checkpoint_id and user_id = p_user_id
     and lease_token = p_lease_token and status = 'resumable';
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

revoke all on function public.claim_bram_execution_checkpoint(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.release_bram_execution_checkpoint(uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.claim_bram_execution_checkpoint(uuid, uuid, text, uuid) to service_role;
grant execute on function public.release_bram_execution_checkpoint(uuid, uuid, uuid, boolean) to service_role;
