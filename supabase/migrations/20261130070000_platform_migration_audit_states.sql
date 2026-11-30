-- Expand migration audit states so an attempt is recorded before SQL execution
-- and ambiguous provider outcomes cannot be mistaken for safe-to-retry failures.
alter table public.integration_migration_runs
  drop constraint if exists integration_migration_runs_status_check;

alter table public.integration_migration_runs
  add constraint integration_migration_runs_status_check
  check (status in ('pending', 'succeeded', 'failed', 'uncertain'));

alter table public.integration_migration_runs
  add column if not exists completed_at timestamptz;

create index if not exists integration_migration_runs_pending_idx
  on public.integration_migration_runs(status, created_at)
  where status in ('pending', 'uncertain');
