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
  sync_branch text,
  last_commit_sha text,
  last_synced_revision bigint,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.project_github_connections add column if not exists sync_branch text;
alter table public.project_github_connections enable row level security;
revoke all on public.project_github_connections from public, anon, authenticated;
grant all on public.project_github_connections to service_role;

-- A rolling 30-day Free chat window requires a larger bound than the
-- original one-day generic limiter. Existing limits and buckets are unchanged.
create or replace function public.consume_user_rate_limit(
  p_user_id uuid, p_bucket text, p_limit integer, p_window_seconds integer
) returns boolean
language plpgsql security definer set search_path = public as $$
declare now_ts timestamptz := clock_timestamp(); used integer;
begin
  if p_user_id is null or p_bucket is null or length(p_bucket) not between 1 and 80
     or p_limit is null or p_limit < 1 or p_limit > 1000000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 2678400 then
    raise exception 'Invalid rate-limit parameters';
  end if;
  insert into public.user_rate_limits as current_bucket
    (user_id,bucket,window_started_at,request_count,updated_at)
  values (p_user_id,p_bucket,now_ts,1,now_ts)
  on conflict (user_id,bucket) do update set
    window_started_at = case when current_bucket.window_started_at + make_interval(secs => p_window_seconds) <= now_ts then now_ts else current_bucket.window_started_at end,
    request_count = case when current_bucket.window_started_at + make_interval(secs => p_window_seconds) <= now_ts then 1 else least(p_limit + 1,current_bucket.request_count + 1) end,
    updated_at = now_ts
  returning request_count into used;
  return used <= p_limit;
end;
$$;
revoke all on function public.consume_user_rate_limit(uuid,text,integer,integer) from public, anon, authenticated;
grant execute on function public.consume_user_rate_limit(uuid,text,integer,integer) to service_role;

create or replace function public.consume_rate_limit_bucket(
  p_subject_key text, p_bucket text, p_limit integer, p_window_seconds integer
) returns boolean
language plpgsql security definer set search_path = public as $$
declare used integer; now_ts timestamptz := clock_timestamp();
begin
  if p_subject_key is null or length(p_subject_key) not between 1 and 180
     or p_bucket is null or length(p_bucket) not between 1 and 80
     or p_limit is null or p_limit < 1 or p_limit > 1000000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 2678400 then
    raise exception 'Invalid rate-limit parameters';
  end if;
  insert into public.rate_limit_buckets(subject_key,bucket,window_started_at,request_count,updated_at)
    values(p_subject_key,p_bucket,now_ts,1,now_ts)
  on conflict(subject_key,bucket) do update set
    window_started_at = case when rate_limit_buckets.window_started_at + make_interval(secs => p_window_seconds) <= now_ts then now_ts else rate_limit_buckets.window_started_at end,
    request_count = case when rate_limit_buckets.window_started_at + make_interval(secs => p_window_seconds) <= now_ts then 1 else least(p_limit + 1,rate_limit_buckets.request_count + 1) end,
    updated_at = now_ts
  returning request_count into used;
  return used <= p_limit;
end;
$$;
revoke all on function public.consume_rate_limit_bucket(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit_bucket(text,text,integer,integer) to service_role;
