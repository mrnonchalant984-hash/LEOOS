-- The runtime adapter supports bounded Gemini browser jobs as well as workspace jobs.
-- Keep the database constraint aligned with RuntimeKind in lib/runtime/github-actions.ts.
alter table public.private_runtime_jobs
  drop constraint if exists private_runtime_jobs_kind_check;

alter table public.private_runtime_jobs
  add constraint private_runtime_jobs_kind_check
  check (kind in ('workspace','leocode','skill','repository','browser'));
