-- Records the verified GitHub repository and last successful workspace sync.
create table if not exists public.project_github_connections (
  project_id uuid primary key references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  repository_full_name text not null,
  repository_url text not null,
  default_branch text not null,
  sync_branch text,
  last_commit_sha text,
  last_synced_revision bigint not null default 0 check (last_synced_revision >= 0),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists project_github_connections_user_idx
  on public.project_github_connections (user_id, updated_at desc);

alter table public.project_github_connections enable row level security;
-- No client policies: all access is mediated by authenticated server routes.

-- Earlier branch migrations may already have created this table without the
-- sync branch column. Make this migration safe for either migration order.
alter table public.project_github_connections
  add column if not exists sync_branch text;
update public.project_github_connections
  set last_synced_revision = 0
  where last_synced_revision is null;
alter table public.project_github_connections
  alter column last_synced_revision set default 0,
  alter column last_synced_revision set not null;
