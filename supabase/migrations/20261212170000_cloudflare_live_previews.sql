create table if not exists public.cloudflare_live_previews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  runtime text not null check (runtime in ('python','php','java','dotnet','go','rust')),
  revision bigint not null check (revision >= 1),
  preview_url text not null,
  preview_token_hash text not null,
  status text not null default 'queued' check (status in ('queued','preparing','installing','starting','ready','failed','stopped')),
  error_code text,
  source_file_count integer not null default 0 check (source_file_count between 0 and 250),
  source_total_bytes bigint not null default 0 check (source_total_bytes between 0 and 8388608),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cloudflare_live_previews_one_per_project unique (project_id)
);

create index if not exists cloudflare_live_previews_owner_updated_idx
  on public.cloudflare_live_previews (owner_id, updated_at desc);

alter table public.cloudflare_live_previews enable row level security;
revoke all on public.cloudflare_live_previews from anon, authenticated;
grant select on public.cloudflare_live_previews to authenticated;

drop policy if exists cloudflare_live_previews_select_own on public.cloudflare_live_previews;
create policy cloudflare_live_previews_select_own
  on public.cloudflare_live_previews
  for select
  to authenticated
  using (owner_id = auth.uid());
