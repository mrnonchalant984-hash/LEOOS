-- Persistent Bram conversation summaries, durable memory jobs, user/project
-- memories, and service-role-only founder metrics.
-- Compatibility fixes: queue every crossed 10-message boundary; use the live
-- bram_executions.error_code schema; report cache_hit_rate as NULL because
-- no cache-hit telemetry is currently stored in production.

alter table public.chats_v2
  add column if not exists conversation_summary text,
  add column if not exists summary_message_count integer not null default 0,
  add column if not exists summary_updated_at timestamptz;

create table if not exists public.bram_memory_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.chats_v2(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  job_type text not null check (job_type in ('conversation_summary', 'memory_extraction')),
  source_message_count integer not null check (source_message_count > 0),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conversation_id, job_type, source_message_count)
);

create index if not exists bram_memory_jobs_queue_idx
  on public.bram_memory_jobs(status, available_at, created_at);
create index if not exists bram_memory_jobs_user_idx
  on public.bram_memory_jobs(user_id, created_at desc);

alter table public.bram_memory_jobs enable row level security;
revoke all on public.bram_memory_jobs from public, anon, authenticated;
grant all on public.bram_memory_jobs to service_role;

create or replace function public.enqueue_bram_conversation_summary()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  message_count integer;
  boundary_count integer;
begin
  if new.messages is distinct from old.messages
     and jsonb_typeof(new.messages) = 'array' then
    message_count := jsonb_array_length(new.messages);

    -- Queue every complete 10-message boundary crossed by this update,
    -- including batched updates that jump over one or more boundaries.
    for boundary_count in
      select generate_series(
        greatest(10, ((coalesce(new.summary_message_count, 0) / 10) + 1) * 10),
        (message_count / 10) * 10,
        10
      )
    loop
      insert into public.bram_memory_jobs (
        user_id, conversation_id, job_type, source_message_count, payload
      )
      values (
        new.user_id,
        new.id,
        'conversation_summary',
        boundary_count,
        jsonb_build_object('message_count', boundary_count)
      )
      on conflict (conversation_id, job_type, source_message_count) do nothing;
    end loop;
  end if;

  return new;
end;
$$;

revoke all on function public.enqueue_bram_conversation_summary()
  from public, anon, authenticated;

drop trigger if exists bram_conversation_summary_enqueue on public.chats_v2;
create trigger bram_conversation_summary_enqueue
after update of messages on public.chats_v2
for each row
execute function public.enqueue_bram_conversation_summary();

create table if not exists public.user_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  memory_type text not null check (memory_type in ('preference', 'project_fact', 'instruction')),
  content text not null check (char_length(content) between 1 and 3000),
  content_hash text check (content_hash is null or char_length(content_hash) = 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_memories_owner_idx
  on public.user_memories(user_id, updated_at desc);
create index if not exists user_memories_project_idx
  on public.user_memories(user_id, project_id, updated_at desc);
create unique index if not exists user_memories_dedup_idx
  on public.user_memories(
    user_id,
    coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid),
    memory_type,
    content_hash
  )
  where content_hash is not null;

alter table public.user_memories enable row level security;
revoke all on public.user_memories from public, anon, authenticated;
grant select, insert, update, delete on public.user_memories to authenticated;
grant all on public.user_memories to service_role;

drop policy if exists user_memories_select_own on public.user_memories;
create policy user_memories_select_own
on public.user_memories for select to authenticated
using (
  auth.uid() = user_id
  and (
    project_id is null
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.user_id = auth.uid()
    )
  )
);

drop policy if exists user_memories_insert_own on public.user_memories;
create policy user_memories_insert_own
on public.user_memories for insert to authenticated
with check (
  auth.uid() = user_id
  and (
    project_id is null
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.user_id = auth.uid()
    )
  )
);

drop policy if exists user_memories_update_own on public.user_memories;
create policy user_memories_update_own
on public.user_memories for update to authenticated
using (
  auth.uid() = user_id
  and (
    project_id is null
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.user_id = auth.uid()
    )
  )
)
with check (
  auth.uid() = user_id
  and (
    project_id is null
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.user_id = auth.uid()
    )
  )
);

drop policy if exists user_memories_delete_own on public.user_memories;
create policy user_memories_delete_own
on public.user_memories for delete to authenticated
using (
  auth.uid() = user_id
  and (
    project_id is null
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.user_id = auth.uid()
    )
  )
);

-- Preserve active legacy memories, assigning a type from their existing source.
insert into public.user_memories (user_id, project_id, memory_type, content)
select distinct on (
  lm.user_id, lm.project_id, lower(trim(lm.memory))
)
  lm.user_id,
  lm.project_id,
  case
    when lm.project_id is not null or lm.source = 'project' then 'project_fact'
    when lm.source in ('workflow', 'agent') then 'instruction'
    else 'preference'
  end,
  trim(lm.memory)
from public.leo_memories lm
where lm.active = true and trim(lm.memory) <> ''
order by
  lm.user_id, lm.project_id, lower(trim(lm.memory)), lm.updated_at desc
on conflict do nothing;

create or replace function public.get_founder_metrics()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if coalesce((select auth.jwt() ->> 'role'), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users', jsonb_build_object(
      'total', (select count(*) from public.profiles),
      'today', (select count(*) from public.profiles where created_at >= date_trunc('day', now())),
      'last_7_days', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
      'last_30_days', (select count(*) from public.profiles where created_at >= now() - interval '30 days')
    ),
    'projects', jsonb_build_object(
      'total', (select count(*) from public.projects)
    ),
    'deployments', jsonb_build_object(
      'triggered', (select count(*) from public.deployment_events)
    ),
    'subscriptions', jsonb_build_object(
      'Standard', (select count(*) from public.subscriptions where lower(plan) = 'standard' and status = 'active' and (current_period_end is null or current_period_end > now())),
      'Pro', (select count(*) from public.subscriptions where lower(plan) = 'pro' and status = 'active' and (current_period_end is null or current_period_end > now())),
      'Business', (select count(*) from public.subscriptions where lower(plan) = 'business' and status = 'active' and (current_period_end is null or current_period_end > now())),
      'Team', (select count(*) from public.subscriptions where lower(plan) = 'team' and status = 'active' and (current_period_end is null or current_period_end > now()))
    ),
    'ai', jsonb_build_object(
      'requests', (select count(*) from public.ai_usage),
      'tokens', (select coalesce(sum(total_tokens), 0) from public.ai_usage),
      -- NULL means cache-hit telemetry is not currently recorded in this schema.
      'cache_hit_rate', null,
      'errors', (select count(*) from public.bram_executions where error_code is not null)
    )
  );
end;
$$;

revoke all on function public.get_founder_metrics()
  from public, anon, authenticated;
grant execute on function public.get_founder_metrics() to service_role;
