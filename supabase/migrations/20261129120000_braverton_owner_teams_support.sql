-- Braverton owner entitlements, internal teams and two-way support foundation.
-- Additive only. No existing subscription, payment, ticket or organization rows are deleted.
-- All mutations are routed through authenticated server APIs using service_role after
-- requireOwner / verified-user checks. Client roles receive no direct write grants.

-- Owner-managed plan overrides are separate from payment subscriptions.
create table if not exists public.owner_plan_entitlement_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_key text not null check (plan_key in ('free','standard','pro','business','unlimited')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  reason text not null check (char_length(btrim(reason)) between 5 and 1000),
  assigned_by uuid not null references public.profiles(id),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id),
  revoke_reason text,
  created_at timestamptz not null default now(),
  check (expires_at is null or expires_at > starts_at),
  check ((revoked_at is null and revoked_by is null) or (revoked_at is not null and revoked_by is not null))
);
create index if not exists owner_plan_overrides_user_active_idx
  on public.owner_plan_entitlement_overrides(user_id, starts_at desc, expires_at)
  where revoked_at is null;
create index if not exists owner_plan_overrides_history_idx
  on public.owner_plan_entitlement_overrides(user_id, created_at desc);
alter table public.owner_plan_entitlement_overrides enable row level security;
revoke all on public.owner_plan_entitlement_overrides from public, anon, authenticated;
grant all on public.owner_plan_entitlement_overrides to service_role;

-- Internal Braverton teams are deliberately separate from customer organizations.
create table if not exists public.braverton_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 3000),
  country text,
  state text,
  city text,
  location_label text,
  is_virtual boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (is_virtual or coalesce(country,'') <> '' or coalesce(city,'') <> '')
);
create table if not exists public.braverton_team_members (
  team_id uuid not null references public.braverton_teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('leader','member')),
  responsibilities text not null default '' check (char_length(responsibilities) <= 2000),
  added_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key(team_id,user_id)
);
create table if not exists public.braverton_team_agents (
  team_id uuid not null references public.braverton_teams(id) on delete cascade,
  agent_id text not null check (char_length(agent_id) between 1 and 100),
  assigned_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key(team_id,agent_id)
);
create table if not exists public.braverton_team_projects (
  team_id uuid not null references public.braverton_teams(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  assigned_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key(team_id,project_id)
);
create index if not exists braverton_team_members_user_idx on public.braverton_team_members(user_id,team_id);
create index if not exists braverton_team_projects_project_idx on public.braverton_team_projects(project_id,team_id);
alter table public.braverton_teams enable row level security;
alter table public.braverton_team_members enable row level security;
alter table public.braverton_team_agents enable row level security;
alter table public.braverton_team_projects enable row level security;
revoke all on public.braverton_teams, public.braverton_team_members, public.braverton_team_agents, public.braverton_team_projects from public, anon, authenticated;
grant all on public.braverton_teams, public.braverton_team_members, public.braverton_team_agents, public.braverton_team_projects to service_role;

-- Extend the existing marketplace support ticket record instead of creating a duplicate
-- ticket table. Messages and internal workflow metadata are stored separately.
alter table public.marketplace_support_tickets
  drop constraint if exists marketplace_support_tickets_status_check;
alter table public.marketplace_support_tickets
  add constraint marketplace_support_tickets_status_check
  check (status in ('open','pending','in_progress','working','resolved','closed'));
alter table public.marketplace_support_tickets
  add column if not exists ticket_reference text,
  add column if not exists category text not null default 'general',
  add column if not exists priority text not null default 'normal',
  add column if not exists assigned_to uuid references public.profiles(id),
  add column if not exists resolved_at timestamptz,
  add column if not exists resolution_note text;
update public.marketplace_support_tickets
   set ticket_reference = 'BRV-' || upper(substr(replace(id::text,'-',''),1,10))
 where ticket_reference is null;
create unique index if not exists marketplace_support_ticket_reference_uidx
  on public.marketplace_support_tickets(ticket_reference)
  where ticket_reference is not null;
create index if not exists marketplace_support_ticket_queue_idx
  on public.marketplace_support_tickets(status,priority,updated_at desc);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.marketplace_support_tickets(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  author_role text not null check (author_role in ('customer','support_admin')),
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique(ticket_id,idempotency_key)
);
create index if not exists support_messages_ticket_created_idx on public.support_messages(ticket_id,created_at);
create table if not exists public.support_internal_notes (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.marketplace_support_tickets(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  note text not null check (char_length(btrim(note)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create table if not exists public.support_notifications (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.marketplace_support_tickets(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null unique,
  notification_type text not null check (notification_type in ('ticket_created','admin_reply','customer_reply','status_changed','assignment_changed')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists support_notifications_recipient_idx on public.support_notifications(recipient_id,created_at desc);
create table if not exists public.support_email_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.marketplace_support_tickets(id) on delete cascade,
  event_key text not null unique,
  provider text not null default 'web3forms' check (provider = 'web3forms'),
  status text not null check (status in ('pending','sent','failed')),
  provider_status_code integer,
  response_summary text,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 5),
  next_attempt_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_email_events_retry_idx
  on public.support_email_events(status,next_attempt_at)
  where status in ('pending','failed');
alter table public.support_messages enable row level security;
alter table public.support_internal_notes enable row level security;
alter table public.support_notifications enable row level security;
alter table public.support_email_events enable row level security;
revoke all on public.support_messages, public.support_internal_notes, public.support_notifications, public.support_email_events from public, anon, authenticated;
grant all on public.support_messages, public.support_internal_notes, public.support_notifications, public.support_email_events to service_role;

-- The existing ticket table remains service-mediated; prevent direct public access
-- to newly added operational metadata and preserve existing application behavior.
