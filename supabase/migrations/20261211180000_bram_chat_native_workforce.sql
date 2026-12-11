-- Chat-native, user-owned AI workforce. Teams and agents are created only from an explicit
-- in-chat request; the UI never needs a separate workforce page.
create table if not exists public.bram_chat_workforce_teams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.chats_v2(id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  objective text not null check (char_length(objective) between 1 and 2000),
  status text not null default 'ready' check (status in ('ready','active','completed','paused','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bram_chat_workforce_agents (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.bram_chat_workforce_teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  role text not null check (char_length(role) between 2 and 100),
  description text not null check (char_length(description) between 1 and 500),
  instructions text not null check (char_length(instructions) between 30 and 4000),
  avatar_seed text not null check (char_length(avatar_seed) between 1 and 40),
  capabilities text[] not null default '{}',
  status text not null default 'available' check (status in ('available','working','waiting','completed','paused','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bram_chat_workforce_teams_user_created_idx
  on public.bram_chat_workforce_teams(user_id, created_at desc);
create index if not exists bram_chat_workforce_agents_team_created_idx
  on public.bram_chat_workforce_agents(team_id, created_at);

alter table public.bram_chat_workforce_teams enable row level security;
alter table public.bram_chat_workforce_agents enable row level security;
revoke all on table public.bram_chat_workforce_teams from public, anon, authenticated;
revoke all on table public.bram_chat_workforce_agents from public, anon, authenticated;
grant select, insert, update, delete on table public.bram_chat_workforce_teams to service_role;
grant select, insert, update, delete on table public.bram_chat_workforce_agents to service_role;

-- Durable execution records and live activity events for chat-native AI workforce teams.
create table if not exists public.bram_chat_workforce_runs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.bram_chat_workforce_teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.chats_v2(id) on delete set null,
  objective text not null check (char_length(objective) between 1 and 8000),
  status text not null default 'queued' check (status in ('queued','running','completed','failed','cancelled')),
  summary text,
  error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bram_chat_workforce_run_events (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.bram_chat_workforce_runs(id) on delete cascade,
  team_id uuid not null references public.bram_chat_workforce_teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  agent_id uuid references public.bram_chat_workforce_agents(id) on delete set null,
  event_type text not null check (char_length(event_type) between 1 and 64),
  message text not null check (char_length(message) between 1 and 500),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists bram_chat_workforce_runs_team_created_idx
  on public.bram_chat_workforce_runs(team_id, created_at desc);
create index if not exists bram_chat_workforce_runs_user_created_idx
  on public.bram_chat_workforce_runs(user_id, created_at desc);
create unique index if not exists bram_chat_workforce_one_active_run_idx
  on public.bram_chat_workforce_runs(team_id) where status in ('queued','running');
create index if not exists bram_chat_workforce_events_run_created_idx
  on public.bram_chat_workforce_run_events(run_id, created_at, id);

alter table public.bram_chat_workforce_runs enable row level security;
alter table public.bram_chat_workforce_run_events enable row level security;
revoke all on table public.bram_chat_workforce_runs from public, anon, authenticated;
revoke all on table public.bram_chat_workforce_run_events from public, anon, authenticated;
grant select, insert, update, delete on table public.bram_chat_workforce_runs to service_role;
grant select, insert, update, delete on table public.bram_chat_workforce_run_events to service_role;
grant usage, select on sequence public.bram_chat_workforce_run_events_id_seq to service_role;
