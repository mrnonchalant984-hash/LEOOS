# Braverton Skill Adoption Matrix

Status: proposed/adaptation backlog. This document does not claim third-party code has been copied or installed.

## Principles
- Adapt workflows into the existing Braverton native skill registry; do not create duplicate agent personalities.
- Keep Bram as the central orchestrator and Gemini as the configured primary model.
- Skills are versioned instruction + tool contracts. A skill cannot claim an action completed without tool evidence.
- Every imported skill must pass license, provenance, dependency, prompt-injection, permission, and test review.
- Load skill instructions on demand; expose concise metadata to Bram to control context cost.
- Skills must declare allowed tools, required inputs, outputs, side effects, and verification criteria.
- Destructive actions and production deployments require explicit authorization.

## Tier 1 — first implementation candidates

| Capability | Upstream reference | Braverton adaptation |
|---|---|---|
| Engineering workflow orchestration | https://github.com/affaan-m/ECC | Planning, task decomposition, review gates; deduplicate commands/subagents |
| TDD, debugging, code review | https://github.com/mattpocock/skills | Test-first workflow, reproduce-before-fix, evidence-based review |
| UI quality and responsive design | https://github.com/Nutlope/hallmark | Design brief, responsive audit, visual acceptance criteria |
| Design critique and polish | https://github.com/pbakaus/impeccable | Accessibility, hierarchy, consistency, polish checklist |
| Code simplicity and maintainability | https://github.com/DietrichGebert/ponytail | Minimal-diff changes, reuse, avoid unnecessary abstraction |
| Security audit | https://github.com/cloudflare/security-audit-skill | Threat modeling, dependency/config review, finding severity and evidence |
| Structured development workflows | https://github.com/obra/superpowers | Brainstorming, planning, implementation, verification workflow |
| General skill patterns | https://github.com/anthropics/skills | Skill packaging and instruction design |
| UI/UX design systems | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill | Design-system research and implementation guidance |
| Frontend/agent workflows | https://github.com/vercel-labs/agent-skills | Frontend quality and agent task patterns |

## Tier 2 — specialized capability references
- Technical visualization: https://github.com/wheresryan22/anatomy
- Visual React editing: https://github.com/onlook-dev/onlook
- Visual page composition: https://github.com/GrapesJS/grapesjs
- Visual website builder: https://github.com/webstudio-is/webstudio
- React visual components: https://github.com/plasmicapp/plasmic

## Skill contract
Each native skill should include:
1. Stable ID, name, version, source/provenance and license review record.
2. Short description and activation conditions.
3. Full instruction body, loaded only when selected.
4. Required and optional inputs.
5. Allowed tool capabilities and permission level.
6. Expected outputs and verification requirements.
7. Tests covering activation, tool authorization, prompt injection, and completion claims.

## Initial native skill families
- architecture-and-planning
- frontend-engineering
- backend-engineering
- ui-ux-and-accessibility
- testing-and-tdd
- debugging-and-root-cause
- code-review-and-refactoring
- application-security
- performance-and-observability
- deployment-and-release
- technical-documentation
- browser-automation

## Acceptance criteria
- Skills appear in the existing registry and can be discovered by Bram.
- Skill content is loaded on demand and does not replace core system policy.
- Skills cannot grant themselves additional tools or permissions.
- Tool execution returns structured evidence.
- A failed or unverified operation is never reported as successful.
- Unit/integration tests cover registry loading, selection, permissions, and completion verification.
