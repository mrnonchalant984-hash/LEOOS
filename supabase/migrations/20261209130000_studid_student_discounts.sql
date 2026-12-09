-- Studid-only university student verification and one-time student discount claims.
-- All access is server-side through the service role; no public policies are added.
create table if not exists public.student_verifications (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  entity_id text not null,
  auth_identifier_hash text,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create unique index if not exists student_verifications_identity_unique
  on public.student_verifications(auth_identifier_hash)
  where auth_identifier_hash is not null;

create table if not exists public.student_discount_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  payment_reference text not null unique references public.payments(reference) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'redeemed')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create unique index if not exists student_discount_one_active_claim_per_user
  on public.student_discount_claims(user_id)
  where status in ('pending', 'redeemed');

create or replace function public.sync_student_discount_claim_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'success' and old.status is distinct from new.status then
    update public.student_discount_claims
      set status = 'redeemed', redeemed_at = coalesce(new.paid_at, now())
      where payment_reference = new.reference and status = 'pending';
  elsif new.status = 'failed' and old.status is distinct from new.status then
    delete from public.student_discount_claims
      where payment_reference = new.reference and status = 'pending';
  end if;
  return new;
end;
$$;

revoke all on function public.sync_student_discount_claim_status() from public, anon, authenticated;

drop trigger if exists payments_student_discount_claim_status on public.payments;
create trigger payments_student_discount_claim_status
  after update of status on public.payments
  for each row execute function public.sync_student_discount_claim_status();

alter table public.student_verifications enable row level security;
alter table public.student_discount_claims enable row level security;
