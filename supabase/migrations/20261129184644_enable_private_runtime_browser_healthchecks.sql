-- Allow the existing private ephemeral runtime to execute a bounded browser healthcheck job.
-- Existing job records and status constraints are preserved.
alter table public.private_runtime_jobs
  drop constraint if exists private_runtime_jobs_kind_check;
alter table public.private_runtime_jobs
  add constraint private_runtime_jobs_kind_check
  check (kind in ('workspace','leocode','skill','repository','browser'));
