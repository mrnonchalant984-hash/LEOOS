-- One-time delivery ledger for prepaid plan expiry reminders.
create table if not exists public.subscription_reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  reminder_days_before smallint not null check (reminder_days_before in (7, 1, 0)),
  expiry_at timestamptz not null,
  status text not null default 'processing' check (status in ('processing', 'sent', 'failed')),
  attempts integer not null default 1 check (attempts > 0),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_reminder_deliveries_once unique (subscription_id, expiry_at, reminder_days_before)
);

create index if not exists subscription_reminder_deliveries_status_updated_idx
  on public.subscription_reminder_deliveries (status, updated_at);

alter table public.subscription_reminder_deliveries enable row level security;
revoke all on table public.subscription_reminder_deliveries from anon, authenticated;
grant all on table public.subscription_reminder_deliveries to service_role;
