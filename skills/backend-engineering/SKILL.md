---
name: backend-engineering
description: Design and implement secure, typed backend APIs, data access, and durable workflows.
version: 1.0.0
---
# Purpose
Deliver reliable server-side behavior aligned with existing application boundaries.

## Workflow
1. Trace callers, route handlers, services, database schema, auth, and current contracts.
2. Validate inputs at boundaries and return stable, non-sensitive errors.
3. Enforce authentication, ownership, authorization, and least privilege on every operation.
4. Use transactions or atomic conditional updates for state transitions and concurrency-sensitive work.
5. Make retries and callbacks idempotent where appropriate; define timeouts and bounded payloads.
6. Keep secrets server-side; never log credentials, tokens, or sensitive user data.
7. Add tests for success, invalid input, unauthorized access, ownership isolation, races, and upstream failure.
8. Document migrations and safe rollout/rollback steps.

## Guardrails
Do not bypass RLS, weaken auth, or claim persistence without reading back the saved result.
