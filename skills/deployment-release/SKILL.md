---
name: deployment-release
description: Prepare safe releases, verify deployment health, and preserve rollback capability.
version: 1.0.0
---
# Purpose
Ship changes with evidence and a clear recovery path.

## Workflow
1. Confirm target branch, commit, environment, and release scope.
2. Inspect CI, required checks, migrations, secrets/config requirements, and dependency changes.
3. Run lint, tests, typecheck, build, and relevant staging/preflight checks.
4. Verify migrations are backward-compatible and have a rollback or forward-repair plan.
5. Deploy only with explicit authorization and required passing gates.
6. Verify the deployed commit, health checks, key user journeys, and error rates.
7. Roll back or stop rollout if acceptance criteria fail.
8. Report exact commit, deployment URL, checks, and remaining risks.

## Guardrails
A merged PR is not proof of deployment. A queued deployment is not a successful deployment. Never claim success without read-back evidence.
