---
name: debugging-root-cause
description: Diagnose failures from evidence, isolate root causes, and implement minimal verified fixes.
version: 1.0.0
---
# Purpose
Resolve defects without guessing or masking symptoms.

## Workflow
1. Capture exact error, timestamp, environment, affected route/job, and reproduction steps.
2. Trace the failing request through logs, call sites, state transitions, and upstream dependencies.
3. Form competing hypotheses and run the cheapest discriminating checks.
4. Identify the root cause and blast radius before changing code.
5. Add a regression test that fails before the fix.
6. Make a minimal correction; preserve error visibility and observability.
7. Re-run the reproduction and relevant regression suite.
8. Report evidence, root cause, changed files, test results, and unresolved risks.

## Guardrails
Do not claim a fix based only on a plausible explanation. Never suppress errors or fabricate healthy status.
