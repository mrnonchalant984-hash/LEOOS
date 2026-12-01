-- Immutable archive references for project workspace undo/restore history.
-- The archive bytes remain in the existing private leo-files bucket.
create table if not exists public.project_workspace_revisions (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  storage_path text not null,
  file_count integer not null default 0 check (file_count >= 0),
  total_bytes bigint not null default 0 check (total_bytes >= 0),
  created_at timestamptz not null default now(),
  primary key (project_id, revision)
);

create index if not exists project_workspace_revisions_user_created_idx
  on public.project_workspace_revisions (user_id, created_at desc);

alter table public.project_workspace_revisions enable row level security;
-- No client policies are intentionally created. Access is server-side only,
-- after the workspace authorization helper verifies project access.
