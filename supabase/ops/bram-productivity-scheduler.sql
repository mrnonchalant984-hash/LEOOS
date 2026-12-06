-- Run manually only after the Bram productivity migration is applied and the
-- bram_scheduler_secret value has been added to Supabase Vault.
-- Jobs are created disabled; an operator must verify endpoint auth and then activate them.

create schema if not exists extensions;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $bram_scheduler$
declare
  reminder_job_id bigint;
  workflow_job_id bigint;
begin
  select jobid into reminder_job_id from cron.job where jobname = 'bram-reminder-delivery' limit 1;
  if reminder_job_id is null then
    reminder_job_id := cron.schedule(
      'bram-reminder-delivery',
      '*/5 * * * *',
      $job$
        select net.http_post(
          url := 'https://leoos-omega.vercel.app/api/cron/bram-productivity',
          headers := jsonb_build_object(
            'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'bram_scheduler_secret'),
            'Content-Type', 'application/json'
          ),
          body := '{}'::jsonb,
          timeout_milliseconds := 55000
        );
      $job$
    );
  end if;
  perform cron.alter_job(job_id := reminder_job_id, active := false);

  select jobid into workflow_job_id from cron.job where jobname = 'bram-workflow-worker' limit 1;
  if workflow_job_id is null then
    workflow_job_id := cron.schedule(
      'bram-workflow-worker',
      '*/5 * * * *',
      $job$
        select net.http_post(
          url := 'https://leoos-omega.vercel.app/api/internal/workflow-worker',
          headers := jsonb_build_object(
            'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'bram_scheduler_secret'),
            'Content-Type', 'application/json'
          ),
          body := '{"limit":5}'::jsonb,
          timeout_milliseconds := 55000
        );
      $job$
    );
  end if;
  perform cron.alter_job(job_id := workflow_job_id, active := false);
end;
$bram_scheduler$;

-- After validating the Vault secret, deployment environment, and both endpoints:
-- select cron.alter_job(jobid := jobid, active := true)
-- from cron.job where jobname in ('bram-reminder-delivery','bram-workflow-worker');
