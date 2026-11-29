-- Internal team task management and auditable activity timeline.
create table if not exists public.braverton_team_tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.braverton_teams(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 180),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null default 'todo' check (status in ('todo','in_progress','blocked','done','cancelled')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_user_id uuid references public.profiles(id) on delete set null,
  assigned_agent_id text,
  due_at timestamptz,
  created_by uuid not null references public.profiles(id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (assigned_user_id is null or assigned_agent_id is null)
);
create index if not exists braverton_team_tasks_team_status_idx
  on public.braverton_team_tasks(team_id,status,priority,updated_at desc);
create index if not exists braverton_team_tasks_assignee_idx
  on public.braverton_team_tasks(assigned_user_id,assigned_agent_id,status);
create table if not exists public.braverton_team_activity (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.braverton_teams(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('team_created','team_updated','member_added','member_removed','agent_assigned','agent_unassigned','project_assigned','project_unassigned','task_created','task_updated')),
  target_type text not null check (target_type in ('team','member','agent','project','task')),
  target_id text,
  summary text not null check (char_length(btrim(summary)) between 1 and 500),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object'),
  created_at timestamptz not null default now()
);
create index if not exists braverton_team_activity_timeline_idx
  on public.braverton_team_activity(team_id,created_at desc);
alter table public.braverton_team_tasks enable row level security;
alter table public.braverton_team_activity enable row level security;
revoke all on public.braverton_team_tasks, public.braverton_team_activity from public, anon, authenticated;
grant all on public.braverton_team_tasks, public.braverton_team_activity to service_role;
