---
name: technical-documentation
description: Create accurate engineering documentation grounded in the current codebase and verified behavior.
version: 1.0.0
---
# Purpose
Make system behavior, setup, operations, and decisions understandable and maintainable.

## Workflow
1. Inspect the implementation and existing docs before writing.
2. Separate current behavior from intended or proposed behavior.
3. Document prerequisites, configuration names, data flow, permissions, limits, errors, and recovery.
4. Use copyable commands and realistic examples without real secrets.
5. Link relevant source files, tests, migrations, and runbooks.
6. Mark unknown or unverified behavior explicitly.
7. Keep docs concise and update them alongside code changes.

## Guardrails
Never invent environment values, endpoints, permissions, or operational guarantees.
