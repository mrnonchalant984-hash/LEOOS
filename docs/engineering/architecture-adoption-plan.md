# Braverton Engineering Ecosystem — Architecture Adoption Plan

Status: implementation plan; no third-party framework or provider is adopted merely by being listed here.

## Existing architecture to preserve
- LEOOS remains the main application and GitHub source of truth.
- LEOOSRUNTIME remains the existing execution runtime.
- Bram remains the central AI engineering orchestrator.
- Gemini remains the primary model provider.
- Supabase remains the application data/auth/storage layer.
- Vercel remains the production deployment target.
- Cloudflare preview infrastructure remains in place where already used.
- Existing MCP/tool orchestration and native skill registry are extended rather than replaced.

## Builder references to study and selectively adapt
| Reference | Relevant patterns |
|---|---|
| https://github.com/stackblitz-labs/bolt.diy | AI builder, provider/tool integration, project editing and preview workflows |
| https://github.com/dyad-sh/dyad | Project filesystem lifecycle, local execution, MCP integration |
| https://github.com/OpenHands/OpenHands | Agent/runtime separation, execution backends and task lifecycle |
| https://github.com/OpenHands/software-agent-sdk | Agent SDK and execution interfaces |
| https://github.com/onlook-dev/onlook | Visual editing mapped to actual React source |
| https://github.com/webstudio-is/webstudio | Visual composition and publishing |
| https://github.com/GrapesJS/grapesjs | Embeddable drag/drop editor and plugin patterns |
| https://github.com/plasmicapp/plasmic | Visual React component integration |

## Integration references
- Vercel AI SDK: https://github.com/vercel/ai — study provider/tool/streaming patterns; do not switch model providers without explicit architecture approval.
- MCP servers: https://github.com/modelcontextprotocol/servers — study connector contracts and least-privilege patterns.
- Playwright: https://github.com/microsoft/playwright — browser-based acceptance tests.
- Stagehand: https://github.com/browserbase/stagehand — optional AI-assisted browser automation; evaluate before adoption.
- Supabase: https://github.com/supabase/supabase — preserve existing database/auth/storage architecture.

## Orchestration references
- Trigger.dev: https://github.com/triggerdotdev/trigger.dev
- Inngest: https://github.com/inngest/inngest

Study durable jobs, retries, idempotency, concurrency, event history and observability. Do not introduce a second workflow engine until a gap is demonstrated in the current runtime.

## Deployment references
- Coolify: https://github.com/coollabsio/coolify
- Next.js: https://github.com/vercel/next.js

Study build isolation, logs, preview deployment, rollback and deployment APIs. Preserve Vercel as the current production target.

## Adoption gates
For every candidate:
1. Confirm repository identity, maintenance, license and security posture.
2. Identify exact files/patterns needed; avoid wholesale copying.
3. Map dependencies and runtime requirements.
4. Compare against existing LEOOS/LEOOSRUNTIME code to avoid duplication.
5. Implement behind a feature flag where practical.
6. Add tests and observability.
7. Verify on a disposable test project before enabling for users.

## Delivery sequence
1. Runner reliability and truthful job status.
2. Native skill registry improvements and Tier 1 skills.
3. Builder filesystem/terminal/MCP workflow improvements.
4. Playwright preview acceptance tests.
5. Visual editing architecture evaluation and incremental implementation.
6. Integration catalog and least-privilege connection management.
7. Durable workflow engine only if existing queue/runtime cannot meet measured requirements.
