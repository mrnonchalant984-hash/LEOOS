-- Bram production architecture: project RAG, framework references, cache and trace telemetry.
-- pgvector is installed in Supabase's extensions schema; the database functions remain server-only.
create extension if not exists vector with schema extensions;

alter table public.project_workspace_sources
  add column if not exists indexed_revision bigint,
  add column if not exists index_status text not null default 'pending'
    check (index_status in ('pending','ready','partial','lexical','empty','failed')),
  add column if not exists index_error text,
  add column if not exists indexed_at timestamptz;

create table if not exists public.bram_project_chunks (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null check (revision >= 0),
  source_path text not null check (char_length(source_path) between 1 and 500),
  chunk_index integer not null check (chunk_index >= 0),
  line_start integer not null check (line_start > 0),
  line_end integer not null check (line_end >= line_start),
  content text not null check (char_length(content) between 1 and 12000),
  content_hash text not null check (char_length(content_hash) = 64),
  source_kind text not null default 'source' check (source_kind in ('source','decision','documentation')),
  framework text,
  embedding extensions.vector(768),
  created_at timestamptz not null default now(),
  unique (project_id, revision, source_path, chunk_index)
);
create index if not exists bram_project_chunks_owner_project_idx
  on public.bram_project_chunks(user_id, project_id, revision desc);
create index if not exists bram_project_chunks_embedding_idx
  on public.bram_project_chunks using hnsw (embedding extensions.vector_cosine_ops)
  where embedding is not null;
create index if not exists bram_project_chunks_content_fts_idx
  on public.bram_project_chunks using gin (to_tsvector('simple', content));
alter table public.bram_project_chunks enable row level security;
revoke all on table public.bram_project_chunks from public, anon, authenticated;
grant all on table public.bram_project_chunks to service_role;

create table if not exists public.bram_framework_chunks (
  id bigint generated always as identity primary key,
  framework text not null,
  title text not null,
  source_url text not null,
  content text not null,
  embedding extensions.vector(768),
  updated_at timestamptz not null default now(),
  unique (framework, title)
);
alter table public.bram_framework_chunks enable row level security;
revoke all on table public.bram_framework_chunks from public, anon, authenticated;
grant all on table public.bram_framework_chunks to service_role;

insert into public.bram_framework_chunks (framework,title,source_url,content) values
('react','React official documentation','https://react.dev/learn','React reference: use function components and hooks; keep components pure; lift shared state to the closest common owner; use effects only to synchronize with external systems; preserve stable list keys; handle loading, empty, error and success states. Verify the installed React version and actual package APIs before proposing dependencies or APIs.'),
('vite','Vite official documentation','https://vite.dev/guide/','Vite reference: inspect vite.config and package scripts; use configured dev, build and preview commands; browser-exposed environment variables must use the configured public prefix; never expose server secrets to client bundles. Verify installed Vite version and plugins.'),
('nextjs','Next.js official documentation','https://nextjs.org/docs','Next.js reference: inspect installed Next.js version and App Router or Pages Router structure; use server components by default in App Router; add use client only for client interactivity; keep secrets and privileged data on the server; use route handlers and server actions according to installed version.'),
('vue','Vue official documentation','https://vuejs.org/guide/','Vue reference: use Composition API consistently with the existing codebase; preserve reactive state semantics; use computed values for derived state; avoid mutating props; verify installed Vue version and build tooling.'),
('svelte','Svelte official documentation','https://svelte.dev/docs','Svelte reference: inspect Svelte and SvelteKit versions before using runes or framework APIs; preserve existing component and load/action conventions; keep secrets server-side.'),
('astro','Astro official documentation','https://docs.astro.build/','Astro reference: prefer static rendering by default; add client directives only to interactive islands; use Astro server endpoints for server-only operations; inspect configured adapters and integrations.'),
('html-js','MDN HTML and JavaScript documentation','https://developer.mozilla.org/en-US/docs/Web','HTML and JavaScript reference: use semantic HTML, accessible labels, progressive enhancement, safe DOM APIs and strict input validation; avoid unsafe HTML injection; verify browser support and existing tooling.')
on conflict (framework,title) do update set source_url=excluded.source_url, content=excluded.content, updated_at=now();

create index if not exists bram_framework_chunks_fts_idx
  on public.bram_framework_chunks using gin (to_tsvector('simple', content));

create table if not exists public.bram_cache_entries (
  cache_key text primary key check (char_length(cache_key) = 64),
  scope text not null check (scope in ('read','tool')),
  project_id uuid references public.projects(id) on delete cascade,
  project_revision bigint,
  payload jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists bram_cache_expiry_idx on public.bram_cache_entries(expires_at);
create index if not exists bram_cache_project_idx on public.bram_cache_entries(project_id, project_revision);
alter table public.bram_cache_entries enable row level security;
revoke all on table public.bram_cache_entries from public, anon, authenticated;
grant all on table public.bram_cache_entries to service_role;

alter table public.bram_executions
  add column if not exists trace_id uuid,
  add column if not exists specialist_role text,
  add column if not exists model_used text,
  add column if not exists cache_hit_status text not null default 'unknown',
  add column if not exists input_tokens bigint not null default 0,
  add column if not exists output_tokens bigint not null default 0,
  add column if not exists latency_ms bigint not null default 0,
  add column if not exists tool_calls_executed jsonb not null default '[]'::jsonb,
  add column if not exists error_codes text[] not null default '{}';
create index if not exists bram_executions_trace_idx on public.bram_executions(trace_id);

create or replace function public.search_bram_project_chunks(
  p_user_id uuid,
  p_project_id uuid,
  p_query text,
  p_embedding extensions.vector(768) default null,
  p_limit integer default 10
)
returns table (
  source_path text, line_start integer, line_end integer, content text,
  source_kind text, similarity double precision, revision bigint
)
language plpgsql
security invoker
set search_path = public, extensions
as $$
begin
  if p_user_id is null or p_project_id is null or not exists (
    select 1 from public.project_workspace_sources s
    where s.project_id = p_project_id and s.user_id = p_user_id
  ) then
    raise exception 'Project access denied';
  end if;

  return query
  with candidates as (
    select c.source_path, c.line_start, c.line_end, c.content, c.source_kind, c.revision,
      case when p_embedding is not null and c.embedding is not null
        then 1 - (c.embedding <=> p_embedding) else 0 end as vector_score,
      ts_rank_cd(to_tsvector('simple', c.content), plainto_tsquery('simple', coalesce(p_query,''))) as text_score
    from public.bram_project_chunks c
    where c.user_id = p_user_id and c.project_id = p_project_id
      and c.revision = (select s.revision from public.project_workspace_sources s where s.project_id = p_project_id)
  )
  select candidates.source_path, candidates.line_start, candidates.line_end, candidates.content,
    candidates.source_kind,
    greatest(candidates.vector_score, least(1.0, candidates.text_score::double precision)),
    candidates.revision
  from candidates
  where candidates.vector_score > 0.25 or candidates.text_score > 0
  order by (candidates.vector_score * 0.75 + least(1.0, candidates.text_score::double precision) * 0.25) desc
  limit greatest(1, least(16, coalesce(p_limit, 10)));
end;
$$;

create or replace function public.search_bram_framework_chunks(
  p_query text,
  p_limit integer default 4
)
returns table (framework text, title text, source_url text, content text, similarity double precision)
language sql
security invoker
set search_path = public, extensions
as $$
  select f.framework, f.title, f.source_url, f.content,
    ts_rank_cd(to_tsvector('simple', f.content || ' ' || f.framework), plainto_tsquery('simple', coalesce(p_query,'')))::double precision
  from public.bram_framework_chunks f
  where to_tsvector('simple', f.content || ' ' || f.framework) @@ plainto_tsquery('simple', coalesce(p_query,''))
  order by 5 desc
  limit greatest(1, least(8, coalesce(p_limit, 4)));
$$;

revoke all on function public.search_bram_project_chunks(uuid,uuid,text,extensions.vector,integer) from public, anon, authenticated;
grant execute on function public.search_bram_project_chunks(uuid,uuid,text,extensions.vector,integer) to service_role;
revoke all on function public.search_bram_framework_chunks(text,integer) from public, anon, authenticated;
grant execute on function public.search_bram_framework_chunks(text,integer) to service_role;

comment on table public.bram_project_chunks is 'Private revision-scoped project source chunks used by Bram RAG.';
comment on table public.bram_framework_chunks is 'Curated framework documentation pointers and verified reference summaries used by Bram.';
comment on table public.bram_cache_entries is 'Server-only cache for deterministic read-only Bram retrieval and tool results.';
