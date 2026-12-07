-- Durable, owner-isolated Bram checkpoints.
-- Checkpoints are service-role-only because they can contain private model context.
create table if not exists public.bram_execution_checkpoints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.chats_v2(id) on delete cascade,
  request_id text not null check (char_length(request_id) between 1 and 128),
  execution_id uuid not null,
  checkpoint_key text not null check (char_length(checkpoint_key) between 1 and 120),
  checkpoint jsonb not null check (jsonb_typeof(checkpoint) = 'object' and pg_column_size(checkpoint) <= 524288),
  status text not null default 'resumable' check (status in ('resumable','consumed','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  consumed_at timestamptz,
  unique (user_id, request_id, checkpoint_key)
);
create index if not exists bram_execution_checkpoints_resume_idx
  on public.bram_execution_checkpoints(user_id, session_id, updated_at desc)
  where status = 'resumable';
alter table public.bram_execution_checkpoints enable row level security;
revoke all on public.bram_execution_checkpoints from anon, authenticated;
grant select, insert, update, delete on public.bram_execution_checkpoints to service_role;

create or replace function public.save_bram_execution_checkpoint(
  p_user_id uuid,
  p_session_id uuid,
  p_request_id text,
  p_execution_id uuid,
  p_checkpoint_key text,
  p_checkpoint jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare saved_id uuid;
begin
  if p_checkpoint is null or jsonb_typeof(p_checkpoint) <> 'object'
     or pg_column_size(p_checkpoint) > 524288 then
    raise exception 'Invalid or oversized Bram checkpoint';
  end if;
  insert into public.bram_execution_checkpoints
    (user_id, session_id, request_id, execution_id, checkpoint_key, checkpoint, status, updated_at)
  values
    (p_user_id, p_session_id, p_request_id, p_execution_id, p_checkpoint_key, p_checkpoint, 'resumable', now())
  on conflict (user_id, request_id, checkpoint_key) do update
    set checkpoint = excluded.checkpoint,
        execution_id = excluded.execution_id,
        status = 'resumable',
        updated_at = now()
    where public.bram_execution_checkpoints.status <> 'consumed'
  returning id into saved_id;
  return saved_id;
end;
$$;

create or replace function public.consume_bram_execution_checkpoint(
  p_checkpoint_id uuid,
  p_user_id uuid
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare changed integer;
begin
  update public.bram_execution_checkpoints
     set status = 'consumed', consumed_at = now(), updated_at = now()
   where id = p_checkpoint_id and user_id = p_user_id and status = 'resumable';
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

revoke all on function public.save_bram_execution_checkpoint(uuid, uuid, text, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.consume_bram_execution_checkpoint(uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_bram_execution_checkpoint(uuid, uuid, text, uuid, text, jsonb) to service_role;
grant execute on function public.consume_bram_execution_checkpoint(uuid, uuid) to service_role;
