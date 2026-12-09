# Bram specialist-agent architecture

## Purpose

Use the useful engineering patterns from ECC as architectural guidance for Bram without importing ECC's full plugin, command catalogue, hooks, agent files, or runtime. Braverton remains a Next.js application with its own agent registry, tool contracts, account permissions, project storage, and GitHub Actions execution provider.

## Patterns to adopt

1. **Specialist-first delegation.** Keep domain work in focused agents (planning, research, development, frontend, backend, database, code review, QA, security, DevOps, documentation). Bram remains the primary coordinator rather than a second specialist catalogue.
2. **Plan before execution.** For multi-step work, create an explicit dependency graph and communicate the plan before file writes or external actions.
3. **Contract-bound handoffs.** Validate each agent's task, context, capabilities, permissions, and output at the boundary. Pass only the context required by the next specialist.
4. **Bounded parallelism.** Execute independent DAG nodes in small batches; block downstream work when a dependency fails or returns an unsatisfied control result. Do not fan out without a limit.
5. **Test and review gates.** Use actual test/build results as evidence. Route code changes through code review and security review when the change surface warrants it. A green model response is not a passing test.
6. **Approval before sensitive actions.** Tool permissions, account entitlements, project ownership, and explicit approvals remain enforced by Braverton's existing policy layer.
7. **Traceable execution.** Persist run state and structured events so the UI can show queued, running, waiting, completed, failed, and blocked outcomes.
8. **Knowledge with provenance.** Retrieve only authorized user/project knowledge and keep durable engineering decisions in the existing project documentation system.

## Existing Braverton foundations

| Concern | Existing implementation |
|---|---|
| Agent catalogue and capabilities | `lib/agents/registry.ts` |
| Agent input/output and UAI envelope validation | `lib/agents/contracts.ts` |
| Dependency planning and bounded DAG execution | `lib/agents/dag-planner.ts` |
| Agent selection, tool permissions, and knowledge retrieval | `lib/agents/manager.ts` |
| Specialist-run endpoint, entitlements, approval and run persistence | `app/api/agents/run/route.ts` |
| Tool orchestration and project actions | `lib/ai/tool-orchestrator.ts` |
| Execution event persistence | `lib/bram/execution-events.ts` |
| Browser jobs | `app/api/agents/computer-use/route.ts` and private `LEOOSRUNTIME` workflow |

The specialist endpoint currently limits one request to at most four selected agents and builds a dependency plan with concurrency capped at two. The DAG utility itself supports a larger graph, but the public endpoint's smaller limit is intentional protection against unbounded fan-out.

## Target engineering loop

For complex code tasks, Bram should coordinate this sequence where relevant:

1. **Understand** — inspect the repository, project state, constraints, and existing conventions.
2. **Plan** — define acceptance criteria, affected files, dependencies, and risk.
3. **Implement** — delegate only the necessary bounded tasks to specialist agents.
4. **Test** — run the checks supported by the connected runtime and preserve the actual output.
5. **Review** — request code review and security review for material or sensitive changes.
6. **Verify** — inspect the resulting diff, commit checks, preview, or deployment result.
7. **Remember** — record durable decisions in the existing project knowledge/docs surface, not as unverified chat claims.

Not every request needs every stage. Simple explanations should not spawn agents or a build pipeline. Destructive, billing, deployment, credential, and production-data actions must continue to use the existing approval and authorization controls.

## Explicit non-goals

- Do not copy ECC's source tree, agent prompts, skills, commands, hooks, or package wholesale.
- Do not create parallel agent registries or duplicate the current DAG/UAI contracts.
- Do not claim every task uses TDD or a security gate until the corresponding execution path and tests enforce it.
- Do not treat browser execution as a persistent logged-in browser. The current private runner is ephemeral, host-restricted, and blocks sensitive actions; interactive approval/resume is not implemented.
- Do not report a build, test, review, deployment, or memory write as complete without the corresponding tool or provider evidence.
