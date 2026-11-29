# Braverton competitive intelligence — 29 November 2026

> Research snapshot, not a permanent price list. Prices below are public USD list prices shown on vendor pages when inspected on 29 Nov 2026. Taxes, regional pricing, annual billing, usage allowances and product packaging can change. Recheck the vendor source before using any figure in Braverton marketing or pricing decisions.
>
> This report distinguishes first-party product claims from community anecdotes. It does not claim that Braverton already implements every opportunity described here.

## Executive summary

The market is converging on two overlapping categories:

1. **Prompt-to-app / visual builders** — Lovable, Bolt, v0, Replit Agent, Base44, Webflow and Framer emphasize fast creation, hosted previews/publishing, visual editing, integrated backend features or design/CMS workflows.
2. **Developer agents and coding environments** — Cursor, Claude Code and Devin Desktop (the current name presented for Windsurf) emphasize working in an existing codebase, agent execution, editor/terminal workflows, usage pools and multi-agent task management.

The differentiation opportunity is not to claim that Braverton can generate better code than all of them. It is to make the whole lifecycle trustworthy: understand an existing project, preserve its architecture, coordinate specialists, change only the intended files, run real checks, preview the actual result, publish only with approval, and continue monitoring it with an auditable history.

The strongest Braverton strategy is therefore **verified software operations and project ownership**, not another generic prompt box.

## Competitor snapshot

| Product | What it does well (first-party positioning) | Public pricing snapshot | Braverton implication |
|---|---|---|---|
| Lovable | Chat-first full-stack app creation, hosted Cloud, custom domains, team roles, design systems, credits, enterprise controls and project/code ownership. | Free; Pro shown at $25/month with 100 monthly credits; Business $50/month; Enterprise platform pricing. | Match the low-friction beginner path and strong design consistency; differentiate with explicit test/deploy evidence, project portability and long-term operations. |
| Bolt.new | Browser-based full-stack websites/apps, live preview, actual code access, hosting, databases, provider choice, custom domains and token rollover. | Free: 1M tokens/month (300K daily); Pro $25/month starting at 10M tokens; Teams $30/member/month. | Cost transparency must explain project-context/token costs; add scoped edits, task plans, verified repairs and recovery checkpoints. |
| v0 | Strong React/Next.js interface generation, visual Design Mode, GitHub sync, and direct Vercel deployment. | Free tier includes 7 messages/day; Plus $30/user/month with monthly credits; Business $100/user/month. | Braverton should keep a polished visual workflow while supporting backend/data/security and non-Vercel production paths where configured. |
| Replit Agent | Integrated browser workspace, project creation, hosting/database, plan mode, parallel agents on higher tiers, and database rollback. | Core $20/month ($18/month billed annually); Pro $100/month ($90 annually); enterprise custom. | Do not compete only on all-in-one convenience. Make provider boundaries, rollback, job status and production evidence visible. |
| Cursor | Developer-oriented editor/agent workflow, cloud agents and automations on higher tiers, AI code review and usage pools. Third-party model usage may be billed separately. | Current pricing page lists Plus $8/month, Premium $30, Super $100 and Ultra $200; third-party model usage is separately billed by use. | Braverton should support code-level control, diffs, branches, tests and usage attribution without requiring a desktop IDE. |
| Windsurf / Devin Desktop | Current official page calls Devin Desktop the new name for Windsurf; positions an IDE plus Agent Command Center for managing agents, with integrations including GitHub, Vercel, Stripe and Datadog. | Official page lists Free, Pro $20/month, Max $200/month and Teams from $80/month plus $40 per full seat. | Multi-agent orchestration is no longer a unique claim. Braverton must differentiate through project context, actual tool permissions, cross-provider operations and verifiable outcomes. |
| Claude Code | Coding agent included in Claude Pro and higher plans; terminal/desktop/web context, project organization, connectors and scheduled handoffs in the broader Claude product. | Pro $20/month monthly or $17/month with annual billing; Max from $100/month. | Braverton should not attempt model-brand parity. Its advantage can be platform-native execution and persistent project operations using its Gemini-first policy. |
| Base44 | Prompt-to-app with production hosting, database/login, in-app code edits, app privacy/team sharing, OAuth-style connectors and GitHub integration/sync. | Free; Starter $16/month annual; Builder $40; Pro $80; Elite $160; enterprise custom. | Match rapid app setup but emphasize transparent backend ownership, security review, migrations, export/import and portability. |
| Webflow | Mature visual website/CMS platform, collaboration, SEO, AI generation, MCP server and hosted web apps. Distinguishes Workspace and per-site plans. | Basic site plan $15/month annual; Premium $25/month annual; workspace pricing is separate. Code export excludes dynamic CMS content; code cannot be reimported as a site. | Do not claim to replace Webflow's mature visual CMS today. Braverton can target editable code ownership, full-stack logic and software lifecycle operations. |
| Framer | High-quality visual marketing sites, CMS, hosting/CDN, SEO, automations, staging, branching/previews and AI agents. | Free; Basic $10/month; Pro $30/month; Enterprise custom. | Compete on quick, polished marketing sites, but add real source-code ownership, backend capabilities, test pipelines and portable deployments. |

## Sources — first-party vendor information

- Lovable pricing and credit rules: https://lovable.dev/pricing
- Bolt pricing, tokens and rollover: https://bolt.new/pricing
- Bolt product overview and code ownership: https://bolt.new/blog/visual-edits
- v0 plans, Design Mode, GitHub and Vercel: https://v0.app/pricing
- Replit plans and agent/rollback features: https://replit.com/pricing
- Cursor pricing: https://cursor.com/pricing
- Cursor usage pools and third-party model billing: https://prod.cursor.com/help/models-and-usage/usage-limits
- Devin Desktop (formerly Windsurf) overview and plans: https://windsurf.com/editor
- Claude plans and Claude Code availability: https://claude.com/pricing
- Base44 plans, GitHub and export: https://base44.com/pricing
- Base44 OAuth/connectors and integration requirements: https://base44.com/integrations
- Webflow site/workspace plans and export boundaries: https://webflow.com/pricing
- Framer plans, CMS, branching, automations and agent credits: https://www.framer.com/pricing

## Community feedback themes (anecdotal, not prevalence estimates)

The following public discussions illustrate recurring failure modes. They are individual user reports, not verified measurements of competitor-wide defect rates.

- **Credit consumption during repair loops:** Lovable users describe small fixes leading to repeated guesses, collateral regressions and multiple paid messages. One discussion recommends inspect-first behavior and stopping after repeated failed guesses: https://www.reddit.com/r/lovable/comments/1wdwdy8/question_about_stopping_lovable_from_burning/
- **A demo can work while production remains unreliable:** a discussion lists recurring post-MVP problems such as deployment failures, third-party integration issues, authentication/database defects and maintainability: https://www.reddit.com/r/lovable/comments/1v3bypd/build_something_if_the_demo_works_but_the_actual/
- **Task drift and costly debugging:** a Replit user reports omitted requirements, unrelated edits and expensive follow-up debugging; another reply notes that task effort and context size can affect usage: https://www.reddit.com/r/replit/comments/1vjf7fm/debugging/
- **Agent hangs and incomplete execution:** a Replit user reports an agent remaining stuck during final checks after a partial build: https://www.reddit.com/r/replit/comments/1plg7ym/agent_got_hung_up_shortly_after_making_my_first/
- **Deployment/provider failures can be outside the generated code:** a Replit publishing complaint describes repeated deployment failures at an infrastructure provisioning stage: https://www.reddit.com/r/replit/comments/1to09km/replit_support_and_publishing_is_awful/
- **Context loss and false claims are expensive:** a discussion argues that partial project context can cause agents to miss migrations and later correct themselves only after user challenge: https://www.reddit.com/r/replit/comments/1rwkmsg/replit_agent_making_mistakes_to_waste_your_money/

Interpretation: these posts support product hypotheses to test, not blanket statements that a competitor is unreliable. The recurring user expectation is that an agent should inspect before editing, stay scoped, show what it changed, and verify the result.

## Competitive capability matrix

| Capability | Strong market examples | Braverton target |
|---|---|---|
| Fast prompt-to-website/app | Lovable, Bolt, v0, Replit, Base44 | One main Bram conversation with clear website vs full-stack intent and a fast first preview |
| Visual editing and design consistency | v0, Lovable, Webflow, Framer | Responsive preview, targeted section edits, shared design tokens and safe diffs |
| Existing-codebase development | Cursor, Claude Code, Devin Desktop, Replit, Bolt | GitHub/ZIP import, persistent project map, file-level edits, branches, diffs and checkpoints |
| Built-in backend and auth | Lovable, Replit, Base44, Bolt | Supabase-backed auth/data workflows with reviewed migrations, RLS and role tests |
| Multi-agent coordination | Replit, Devin Desktop, other coding-agent platforms | Bram coordinates specialists with explicit scopes, permissions, parent/child trace and failure handling |
| Usage visibility | Lovable, Bolt, Replit, Cursor | Per-task input/output tokens, model/provider, estimated vs actual cost, plan balance and stop-before-run budget controls |
| Production publishing | v0/Vercel, Replit, Lovable, Bolt, Webflow, Framer | GitHub source-of-truth, Vercel production publish, approval, provider verification and rollback |
| Preview/runtime control | Replit and browser builders provide integrated execution; Cloudflare is a distinct provider option | Verified Cloudflare Workers preview runtime, isolated builds, real URL health checks, logs, leases, retries and cleanup. Current app evidence is static Cloudflare Pages preview only; this target is not complete. |
| Ongoing operations | Replit rollback, Webflow/Framer hosting and platform integrations, developer observability tools | Live health, incidents, background jobs, provider connections, migration state and operational recommendations |
| Marketplace/business workflows | Mostly external integrations or app-specific generated features | Existing Braverton Market, payments, seller operations, affiliates, supplier workflows and business analytics |

## Differentiation priorities

### P0 — Trust before breadth
1. **Evidence-first execution receipts:** show changed files, commit, commands/checks, actual outputs, preview URL and provider deployment IDs. Distinguish proposed, executed, verified and externally blocked.
2. **Inspect → plan → patch:** read the relevant files and project conventions first; show a concise change plan; edit the smallest safe surface; stop rather than retry blindly after repeated failures.
3. **Persistent project intelligence:** maintain a versioned project map (framework, routes, data model, key dependencies, scripts, architecture decisions, known errors and deployment contract) tied to the repository commit. Refresh after changes; do not treat summaries as source of truth.
4. **Recovery by default:** checkpoint before risky changes, preserve diffs, provide a tested rollback path, and never run destructive migrations without an explicit owner gate.
5. **Transparent usage controls:** attribute tokens and provider calls to the task/specialist; estimate before expensive work; enforce budgets and explain context-size costs. Do not turn estimates into actual provider bills.

### P1 — End-to-end developer operations
6. **Dual builder:** first-class normal websites and full-stack apps, with clear workflows and shared preview/editing primitives.
7. **Real test and browser verification:** typecheck, lint, unit/integration tests, browser smoke tests and accessibility checks, with honest skipped/blocked states.
8. **Provider-neutral deployment contract:** Vercel production, separately verified Cloudflare Workers previews, and portable GitHub source. Keep the existing Pages static preview as a distinct path until safely migrated.
9. **Specialist orchestration with accountability:** agents have narrowly defined capabilities and return structured evidence; Bram alone coordinates writes under user permissions/approval.
10. **Integration health and least privilege:** connection expiry, scopes, revocation, last successful check and actionable repair guidance.

### P2 — Ecosystem advantage
11. **Continuous operations:** monitor application errors, provider health, queues, deployments, database changes and notifications; surface owner-only operational insight securely.
12. **Business ecosystem:** integrate existing Market, prepaid plans, AI usage, affiliate and supplier workflows with financial reconciliation.
13. **Portability and customer ownership:** export source and project metadata; provide migration instructions; avoid proprietary lock-in and hidden hosting requirements.
14. **Beginner-to-pro workflow:** approachable guided prompts with optional advanced controls, logs, terminal and code editor.

## What Braverton should not claim yet

- It does not yet have a verified general Cloudflare Workers preview/build runtime; the current documented preview implementation is static Cloudflare Pages and is disabled/not account-tested pending migration/configuration.
- A GitHub Actions job is finite and disposable; it is not a persistent terminal or always-on project environment.
- Specialist count is not itself a competitive advantage; only real, permissioned, tool-backed responsibilities count.
- A UI for tests, rollback, health or integrations is not proof that the underlying operation is implemented and verified.
- No competitor weakness should be marketed without a reproducible benchmark or a clearly attributed user report.

## Benchmark programme

Build a reproducible internal benchmark with equivalent prompts and project fixtures across Braverton and accessible competitors. Record exact plan/model, context size, usage consumed, changed files, test results, preview success, task completion time, collateral regressions and exportability.

Required scenarios:
1. Build a responsive 5-page business website with contact form and SEO metadata.
2. Build a database-backed portal with authentication, role-based access and CRUD.
3. Import an existing repository and add one feature without rewriting unrelated code.
4. Diagnose a seeded bug and prove the repair with a regression test.
5. Apply a safe additive migration and verify RLS/negative authorization cases.
6. Deploy a preview, test its URL, then publish only after explicit approval.
7. Recover from a failed build/provider outage using a checkpoint and truthful incident report.

Do not publish a winner ranking until these tests have been run with equivalent conditions. This document is a research baseline and strategic recommendation, not benchmark results.

## Research method and limitations

- Product capabilities and prices were taken from the linked first-party pages wherever available, inspected 29 Nov 2026.
- Community reports are illustrative anecdotes and are not statistically representative.
- Pricing pages may vary by country, tax, billing term, account eligibility and promotional offers.
- Product capabilities evolve quickly; revalidate before public comparison pages or commercial decisions.
