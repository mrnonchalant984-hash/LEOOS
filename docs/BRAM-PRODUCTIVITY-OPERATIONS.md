# Bram productivity scheduling operations

## Included application functionality
- Owner-scoped persistent reminders with once/daily/weekly/monthly recurrence.
- Owner-scoped calendar events with bounded date queries and IANA timezone validation.
- A lease-based reminder claim RPC so concurrent workers cannot claim the same reminder.
- Authenticated reminder delivery through the cron endpoint; email delivery is optional and uses Resend only when configured.
- Timezone-aware interval/daily/weekly workflow schedule calculation and enqueueing.

## Required deployment configuration
- Set `CRON_SECRET` to a random secret of at least 32 characters in the Braverton deployment.
- If `RESEND_API_KEY` and `CONTACT_FROM_EMAIL` are not configured, reminders still create in-app delivery records; email is reported as not configured.
- The same scheduler secret must be stored in Supabase Vault under the name `bram_scheduler_secret`. Never commit the value or place it in SQL source.

## Apply and activate in stages
1. Review and apply `20261206150000_bram_productivity_core.sql` and `20261206150002_timezone_aware_workflow_scheduler.sql` to a non-production database first.
2. Verify RLS: authenticated users can read only their own reminder/delivery/calendar rows; writes to reminders and delivery records are service-role-only; calendar writes are owner-scoped.
3. Configure the deployment's `CRON_SECRET` and optionally Resend.
4. Add the same secret to Supabase Vault as `bram_scheduler_secret`.
5. Run `supabase/ops/bram-productivity-scheduler.sql`. It creates the five-minute Supabase Cron jobs **disabled**.
6. Test both endpoints manually with the configured secret. Confirm an owned due reminder is claimed once, in-app delivery is recorded, and email uses the stable idempotency key.
7. Only after those checks, activate both jobs with the final SQL statement in the ops script. Verify `cron.job` and `net._http_response`/worker logs after the first scheduled run.

The migration deliberately does not install pg_cron/pg_net or enable jobs. Extension availability, Vault setup, production secret configuration, and activation are operator-controlled prerequisites. Vercel Hobby cron's daily cadence is not suitable for five-minute reminders.
