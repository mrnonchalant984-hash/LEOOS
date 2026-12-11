create table if not exists public.bram_chat_workforce_runs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.bram_chat_workforce_teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.chats_v2(id) on delete set null,
  status text not null default 'queued' check (status in ('queued','running','completed','failed','cancelled')),
  objective text not null check (char_length(objective) between 1 and 8000),
  summary text,
  error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.bram_chat_workforce_run_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.bram_chat_workforce_runs(id) on delete cascade,
  team_id uuid not null references public.bram_chat_workforce_teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  agent_id uuid references public.bram_chat_workforce_agents(id) on delete set null,
  event_type text not null check (event_type in ('team_started','agent_started','agent_completed','agent_failed','team_completed','team_failed')),
  message text not null check (char_length(message) between 1 and 1000),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bram_chat_workforce_runs_team_idx on public.bram_chat_workforce_runs(team_id,created_at desc);
create index if not exists bram_chat_workforce_events_run_idx on public.bram_chat_workforce_run_events(run_id,created_at);
alter table public.bram_chat_workforce_runs enable row level security;
alter table public.bram_chat_workforce_run_events enable row level security;
revoke all on table public.bram_chat_workforce_runs from public, anon, authenticated;
revoke all on table public.bram_chat_workforce_run_events from public, anon, authenticated;
grant select,insert,update,delete on public.bram_chat_workforce_runs to service_role;
grant select,insert,update,delete on public.bram_chat_workforce_run_events to service_role;
