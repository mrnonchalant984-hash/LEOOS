-- Support staff authorization, private attachments, refund review and integration probe history.
-- All records are service-mediated through authenticated server routes. No direct client table grants.

create table if not exists public.support_staff_role_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  target_user_id uuid not null references public.profiles(id),
  previous_role text not null,
  new_role text not null check (new_role in ('user','support_admin')),
  reason text not null check (char_length(btrim(reason)) between 5 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists support_staff_role_events_target_idx
  on public.support_staff_role_events(target_user_id,created_at desc);
alter table public.support_staff_role_events enable row level security;
revoke all on public.support_staff_role_events from public, anon, authenticated;
grant all on public.support_staff_role_events to service_role;

create table if not exists public.support_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.marketplace_support_tickets(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_path text not null unique,
  file_name text not null check (char_length(btrim(file_name)) between 1 and 180),
  content_type text not null check (content_type in ('image/png','image/jpeg','image/webp','application/pdf','text/plain')),
  size_bytes bigint not null check (size_bytes between 1 and 8388608),
  created_at timestamptz not null default now()
);
create index if not exists support_attachments_ticket_idx
  on public.support_attachments(ticket_id,created_at);
alter table public.support_attachments enable row level security;
revoke all on public.support_attachments from public, anon, authenticated;
grant all on public.support_attachments to service_role;

create table if not exists public.support_refund_reviews (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null unique references public.marketplace_support_tickets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_amount numeric(14,2) not null check (requested_amount > 0),
  currency text not null check (currency in ('NGN','USD','EUR','GBP')),
  payment_reference text,
  customer_reason text not null check (char_length(btrim(customer_reason)) between 10 and 3000),
  status text not null default 'requested' check (status in ('requested','under_review','approved_for_manual_processing','declined','customer_withdrew')),
  decision_note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status in ('requested','under_review') and reviewed_at is null) or status in ('approved_for_manual_processing','declined','customer_withdrew') or reviewed_at is not null)
);
create index if not exists support_refund_reviews_queue_idx
  on public.support_refund_reviews(status,created_at desc);
alter table public.support_refund_reviews enable row level security;
revoke all on public.support_refund_reviews from public, anon, authenticated;
grant all on public.support_refund_reviews to service_role;

create table if not exists public.braverton_integration_probe_runs (
  id uuid primary key default gen_random_uuid(),
  integration_key text not null,
  status text not null check (status in ('healthy','degraded','unavailable','not_configured','manual_verification_required')),
  summary text not null check (char_length(btrim(summary)) between 1 and 1000),
  duration_ms integer not null default 0 check (duration_ms >= 0),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object'),
  probed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists braverton_integration_probe_runs_latest_idx
  on public.braverton_integration_probe_runs(integration_key,created_at desc);
alter table public.braverton_integration_probe_runs enable row level security;
revoke all on public.braverton_integration_probe_runs from public, anon, authenticated;
grant all on public.braverton_integration_probe_runs to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('support-attachments','support-attachments',false,8388608,
  array['image/png','image/jpeg','image/webp','application/pdf','text/plain'])
on conflict (id) do update set
  name=excluded.name,
  public=false,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;
