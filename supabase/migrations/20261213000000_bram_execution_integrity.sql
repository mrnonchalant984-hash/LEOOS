-- Durable Bram execution lifecycle and tool invocation ledger.
-- Privileged server writes use service_role; users can only read their own records.

create table if not exists public.bram_executions (
  execution_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.chats_v2(id) on delete cascade,
  request_id text not null check (char_length(request_id) between 1 and 128),
  project_id uuid references public.projects(id) on delete set null,
  operation text not null check (char_length(operation) between 1 and 100),
  status text not null check (status in ('RECEIVED','PLANNING','EXECUTING','VERIFYING','COMPLETED','FAILED','RECOVERING')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((status not in ('COMPLETED','FAILED')) or completed_at is not null)
);
create index if not exists bram_executions_owner_updated_idx on public.bram_executions(user_id, updated_at desc);
create index if not exists bram_executions_session_idx on public.bram_executions(session_id, created_at desc);
create index if not exists bram_executions_project_idx on public.bram_executions(project_id, created_at desc);

create table if not exists public.bram_tool_invocations (
  id bigint generated always as identity primary key,
  execution_id uuid not null references public.bram_executions(execution_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.chats_v2(id) on delete cascade,
  request_id text not null,
  project_id uuid references public.projects(id) on delete set null,
  tool_name text not null check (char_length(tool_name) between 1 and 120),
  arguments_redacted jsonb not null default '{}'::jsonb,
  response_summary text not null default '' check (char_length(response_summary) <= 12000),
  verification_status text not null check (verification_status in ('pending','verified','failed','skipped')),
  succeeded boolean not null,
  error_code text,
  retry_count integer not null default 0 check (retry_count between 0 and 10),
  invoked_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists bram_tool_invocations_execution_idx on public.bram_tool_invocations(execution_id, invoked_at);
create index if not exists bram_tool_invocations_owner_idx on public.bram_tool_invocations(user_id, invoked_at desc);

alter table public.bram_executions enable row level security;
alter table public.bram_tool_invocations enable row level security;

drop policy if exists "Users read own Bram executions" on public.bram_executions;
create policy "Users read own Bram executions" on public.bram_executions
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users read own Bram tool invocations" on public.bram_tool_invocations;
create policy "Users read own Bram tool invocations" on public.bram_tool_invocations
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.bram_executions from public, anon, authenticated;
revoke all on table public.bram_tool_invocations from public, anon, authenticated;
grant select on public.bram_executions to authenticated;
grant select on public.bram_tool_invocations to authenticated;
grant all on public.bram_executions to service_role;
grant all on public.bram_tool_invocations to service_role;
