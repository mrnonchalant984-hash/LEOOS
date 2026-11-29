-- Auditable history for customer refund-review decisions; no payment action is performed.
create table if not exists public.support_refund_review_events (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.support_refund_reviews(id) on delete cascade,
  ticket_id uuid not null references public.marketplace_support_tickets(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  actor_role text not null check (actor_role in ('customer','support_admin')),
  from_status text,
  to_status text not null check (to_status in ('requested','under_review','approved_for_manual_processing','declined','customer_withdrew')),
  decision_note text,
  created_at timestamptz not null default now()
);
create index if not exists support_refund_review_events_timeline_idx
  on public.support_refund_review_events(review_id,created_at desc);
alter table public.support_refund_review_events enable row level security;
revoke all on public.support_refund_review_events from public, anon, authenticated;
grant all on public.support_refund_review_events to service_role;
