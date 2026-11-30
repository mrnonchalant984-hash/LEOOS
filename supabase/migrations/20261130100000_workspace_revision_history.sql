-- Retain immutable private archive snapshots so users can inspect and restore real workspace versions.
create table if not exists public.project_workspace_source_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null check (revision >= 0),
  storage_path text not null,
  file_count integer not null default 0 check (file_count >= 0 and file_count <= 1500),
  total_bytes bigint not null default 0 check (total_bytes >= 0 and total_bytes <= 52428800),
  created_at timestamptz not null default now(),
  unique(project_id, revision),
  constraint project_workspace_source_versions_path_owner check (
    storage_path like ('project-workspaces/' || user_id::text || '/' || project_id::text || '/%')
  )
);
create index if not exists project_workspace_source_versions_recent_idx
  on public.project_workspace_source_versions(project_id, created_at desc);
alter table public.project_workspace_source_versions enable row level security;
drop policy if exists "Users can read their own workspace source versions" on public.project_workspace_source_versions;
create policy "Users can read their own workspace source versions"
  on public.project_workspace_source_versions for select to authenticated using (auth.uid() = user_id);
comment on table public.project_workspace_source_versions is
  'Immutable archive references for project source restore and undo/redo history. Writes are server-side only.';
