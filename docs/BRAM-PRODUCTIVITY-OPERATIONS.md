# Bram productivity scheduling operations

## Included application functionality
- Owner-scoped persistent reminders with once/daily/weekly/monthly recurrence.
- Owner-scoped calendar events with bounded date queries and IANA timezone validation.
- A lease-based reminder claim RPC so concurrent workers cannot claim the same reminder.
- Authenticated reminder delivery through the cron endpoint; email delivery is optional and uses Resend only when configured.
- Timezone-aware interval/daily/weekly workflow schedule calculation and enqueueing.

## Required deployment configuration
- Set `BRAM_SCHEDULER_SECRET` or `CRON_SECRET` to a random secret of at least 32 characters in the Braverton deployment. Set `WORKFLOW_WORKER_ENABLED=true` to permit the durable workflow worker.
- If `RESEND_API_KEY` and `CONTACT_FROM_EMAIL` are not configured, reminders still create in-app delivery records; email is reported as not configured.
- For the GitHub Actions scheduler, configure repository variables `BRAM_PRODUCTIVITY_SCHEDULER_ENABLED=true`, `BRAM_PRODUCTIVITY_SITE_URL=https://leoos-omega.vercel.app`, and (for durable workflows) `BRAM_WORKFLOW_SCHEDULER_ENABLED=true`. Configure repository secret `BRAM_SCHEDULER_SECRET` to match the deployment scheduler secret. Never commit or print this value.

## Apply and activate in stages
1. Review and apply `20261206150000_bram_productivity_core.sql` and `20261206150002_timezone_aware_workflow_scheduler.sql` to a non-production database first.
2. Verify RLS: authenticated users can read only their own reminder/delivery/calendar rows; writes to reminders and delivery records are service-role-only; calendar writes are owner-scoped.
3. Configure the deployment's `CRON_SECRET` and optionally Resend.
4. Enable the repository variables and secret listed above. The existing `.github/workflows/bram-productivity.yml` runs every five minutes but remains disabled until its explicit enable flags are set. The same workflow can invoke the existing durable workflow worker when `BRAM_WORKFLOW_SCHEDULER_ENABLED=true`.
5. Test both endpoints manually with the configured secret. Confirm an owned due reminder is claimed once, in-app delivery is recorded, and email uses the stable idempotency key.
6. Enable the GitHub Actions workflow only after staging acceptance. Verify scheduled workflow runs and endpoint responses after the first run.

The migration deliberately does not install pg_cron/pg_net or enable jobs. The optional `supabase/ops/bram-productivity-scheduler.sql` is an alternative for teams that prefer Supabase Cron and Vault; do not activate both schedulers simultaneously. Vercel Hobby cron's daily cadence is not suitable for five-minute reminders.
