---
name: supabase-database-engineering
description: Design and maintain Supabase/Postgres schemas, migrations, RLS, and data integrity.
version: 1.0.0
---
# Purpose
Make database changes additive, tenant-safe, observable, and reversible.

## Workflow
1. Inspect the live schema, existing migrations, relationships, indexes, triggers, policies, and application queries.
2. Preserve the single canonical database; do not create parallel schemas or duplicate tables without a clear migration case.
3. Write additive, idempotent migrations with explicit constraints and indexes.
4. Enable RLS and test owner/tenant isolation for select, insert, update, and delete.
5. Keep privileged service-role operations server-side and narrowly scoped.
6. Test migration from the current schema and verify rollback/forward-repair strategy.
7. Compare expected and actual schema after applying migrations in staging.

## Guardrails
Never assume a migration was applied because its file exists. Never expose service-role credentials or disable RLS to make a feature work.
