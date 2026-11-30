-- Team-owned workspace access, durable revision history, and GitHub sync metadata.
alter table public.projects
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;
create index if not exists projects_organization_created_idx
  on public.projects(organization_id, created_at desc) where organization_id is not null;

create table if not exists public.project_workspace_revisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  storage_path text not null,
  file_count integer not null default 0 check (file_count >= 0 and file_count <= 1500),
  total_bytes bigint not null default 0 check (total_bytes >= 0 and total_bytes <= 52428800),
  created_at timestamptz not null default now(),
  unique(project_id, revision),
  check (storage_path like ('project-workspaces/' || user_id::text || '/' || project_id::text || '/%'))
);
create index if not exists project_workspace_revisions_project_idx
  on public.project_workspace_revisions(project_id, revision desc);
alter table public.project_workspace_revisions enable row level security;
revoke all on public.project_workspace_revisions from public, anon, authenticated;
grant all on public.project_workspace_revisions to service_role;

create table if not exists public.project_github_connections (
  project_id uuid primary key references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  repository_full_name text not null,
  repository_url text not null,
  default_branch text not null default 'main',
  last_commit_sha text,
  last_synced_revision bigint,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.project_github_connections enable row level security;
revoke all on public.project_github_connections from public, anon, authenticated;
grant all on public.project_github_connections to service_role;
