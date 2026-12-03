---
name: testing-tdd
description: Use test-driven development and layered verification to prevent regressions.
version: 1.0.0
---
# Purpose
Turn requirements and bug reports into repeatable tests and safe changes.

## Workflow
1. Reproduce the behavior and capture the failing case before editing.
2. Write the smallest test that expresses the expected behavior.
3. Add boundary, negative, authorization, concurrency, and regression cases where relevant.
4. Implement the minimal change that makes the tests pass.
5. Run focused tests first, then relevant suite, typecheck, lint, and build.
6. For UI flows, test accessible interactions and responsive states; use browser automation only where available.
7. Record exact commands and outcomes. Distinguish not-run, blocked, failed, and passed.

## Guardrails
Never delete or weaken a test merely to obtain a green run. Do not infer CI success from local tests.
