---
name: architecture-planning
description: Plan reliable software architecture and implementation sequences before changing a project.
version: 1.0.0
---
# Purpose
Turn product requirements into a verifiable implementation plan.

## Workflow
1. Inspect the existing repository, runtime, data model, auth, integrations, tests, and deployment path before proposing changes.
2. Restate the requested outcome as observable acceptance criteria.
3. Identify the smallest coherent design that fits current architecture; do not introduce a new service or dependency without a measured need.
4. Trace data flow, trust boundaries, failure modes, migrations, compatibility, and rollback.
5. Split work into dependency-ordered changes with explicit files, tests, and release gates.
6. Ask before destructive, paid, externally visible, or production actions.
7. Report unknowns and blockers; never present a plan as implemented work.

## Output
Decision summary, current-state evidence, proposed design, risks, ordered tasks, tests, and rollout/rollback.
