# Braverton Platform Transformation — Implementation Ledger

> Status: active, evidence-led transformation. This document is a work ledger, not a declaration that every item is complete.
> Application PR: #63 — `fix/bram-agent-orchestration-p0-p2`
> Runtime companion branch: `mrnonchalant984-hash/LEOOSRUNTIME:feat/braverton-runtime-transformation`
> Production safety: no merge, production deploy, production migration, destructive database operation, financial transfer, or secret rotation is authorized by this work item.

## Product contract

**Braverton — Build what you imagine.** Braverton is an AI software development operating system for research, planning, website creation, full-stack application development, verification, preview, production publishing, operations, and continuous improvement.

Preserve existing features and customer data. GitHub remains the source of truth for project code; Vercel remains the production publishing provider; Cloudflare Workers remain the preview provider. Keep the Gemini-first, free-tier strategy. Do not introduce paid OpenAI or Claude fallback behavior. Do not claim actions, integrations, tests, previews, or deployments succeeded without provider/backend evidence.

## Implementation status legend

- [ ] Not yet inspected or implemented
- [~] Partially present; further audit or verification required
- [x] Verified in this branch with evidence recorded below
- [!] Blocked by external access, credentials, provider capability, or owner approval

## Initial repository evidence

### Main application — `mrnonchalant984-hash/LEOOS`

- [x] Confirmed PR #63 is open, draft, targets `main`, and is not merged. Latest inspected PR head before the orchestration type fix: `da5415f26e9634e09b70da200d9b7d9de0ac6f01`.
- [x] Confirmed the application has Next.js 16, React 19, TypeScript, Supabase, Paystack, GitHub, Vercel and Cloudflare-related dependencies/configuration in `package.json`.
- [x] Confirmed existing scripts include lint, tests, typecheck, production build, database dry-run, staging smoke, MCP smoke, live-service checks, and visual QA.
- [x] Confirmed existing project import/ZIP handling, split-screen builder, code editor, and Cloudflare preview worker/result routes through source and existing test references. This establishes existing implementation, not end-to-end production readiness.
- [x] Confirmed Cloudflare preview queue/worker/result APIs claim jobs through `claim_cloudflare_preview_jobs`, write heartbeats, renew leases, and record worker events; the result route validates lease ownership and deployment URL and applies bounded retries.
- [x] Inspected `docs/architecture/EXISTING_SYSTEM_MAP.md`: the current preview path is documented as static-only Cloudflare Pages deployment of bounded prebuilt assets through Wrangler, not arbitrary Next.js project builds, terminal execution, or a persistent Cloudflare Workers dev environment. The same map says the preview path is disabled by default and the initial preview migration was unapplied/not account-tested at the time of that map. Verify current migration/configuration state before claiming availability.
- [x] Confirmed Paystack webhook verifies HMAC-SHA512 signatures and has provider-event idempotency handling, with a compatibility path when the event column is unavailable. Full refund, dispute, payout, and reconciliation coverage remains to be audited.
- [x] Existing architecture documentation identifies the initial Cloudflare static-preview migration as unapplied and the feature as disabled/not account-tested at the time of that audit; current remote migration state is still unverified. Do not enable or claim preview availability from source alone.
- [x] Confirmed PR #63 already contains Bram specialist orchestration, MCP request forwarding, Gemini voice routing, and canonical pricing access. Preserve those changes.
- [x] Confirmed latest inspected CI run on commit `da5415f`: Docker Image CI succeeded; CI ran 646 tests (644 passed, 2 skipped, 0 failed), then failed TypeScript in `lib/agents/manager.ts` at the nullable allowed-agent list and nullable child run ID. Typecheck and production build were skipped after that failure.
- [x] Applied a targeted fix for those two TypeScript errors in `lib/agents/manager.ts` in commit `99d871fb33daf1a514573b5cf970f2b1eceaa48d`. CI for this new head must be checked before calling the fix verified.
- [x] Added the Braverton canonical branding regression test and removed the structured-data alias `Braverton OS` in subsequent commits; CI for the latest head is pending.
- [~] The inspected README includes product feature descriptions and operational caveats, but also stale technical references and inconsistent historical naming. A full user-facing branding sweep is not yet complete.
- [~] Supabase config exposes the `public` schema and has broad local network defaults; these are configuration observations only, not proof of production exposure. Audit remote schema grants/RLS/function grants before changing anything.
- [~] Package dependencies include OpenAI and Anthropic SDKs. Their presence alone does not prove they are active fallbacks; trace imports, runtime selection and production paths before removal. Gemini-first behavior is a non-negotiable constraint.

### Private runtime — `mrnonchalant984-hash/LEOOSRUNTIME`

- [x] Confirmed repository exists, is private, and uses `main` as default branch.
- [x] Confirmed README documents ephemeral GitHub Actions execution, signed one-time job tickets, authenticated callback retrieval, bounded results, and disposable GitHub-hosted runners.
- [x] Confirmed README explicitly states the runner is not a persistent terminal or always-on sandbox; preserve this truthful capability boundary.
- [x] Inspected `.github/workflows/workspace-runtime.yml`: it is a manually dispatched, 20-minute GitHub Actions job with `contents: read`, one-time HMAC payload retrieval, bounded result callback, and workload kinds `workspace`, `leocode`, `skill`, `repository`, and `browser`. It is a finite disposable runner, not a Cloudflare Worker.
- [x] Distinguished the two execution systems: Cloudflare Worker preview routes are in the application; the private repository currently handles GitHub-hosted workspace/agent jobs. Do not conflate a verified Cloudflare website preview with a persistent interactive development terminal.
- [x] Confirmed README contains legacy LeonardX/Leo OS branding and legacy environment variable names. Update descriptive/user-facing wording, but preserve compatibility-sensitive variable names until application/runtime contracts are migrated together.
- [x] Created companion branch `feat/braverton-runtime-transformation`; no changes to runtime `main`.
- [!] A complete runtime tree/workflow/script audit is still required. Initial guessed paths `package.json`, `wrangler.toml`, and `src/index.ts` do not exist; do not assume this repo is a Worker project or invent files. Inspect actual workflow and script paths before editing execution behavior.

## Dependency map — initial, to be validated

```text
Browser / Mobile client
  -> Next.js App Router pages, layouts, workspace and Bram chat
  -> authenticated API routes / server actions / middleware
      -> Supabase Auth + Postgres + Storage + RLS
      -> Gemini provider adapter + agent registry/manager + tool orchestrator
      -> GitHub App / repository and PR operations
      -> Cloudflare preview queue + worker callbacks
      -> Vercel production deployment integration
      -> Paystack checkout + signed webhook + payment ledger
      -> email / push / notification providers
      -> automation and scheduled-job workers
Private GitHub Actions runtime
  -> one-time signed payload/result callbacks
  -> authenticated owner-scoped runtime job records in Supabase
```

This is a working map inferred from repository documentation and inspected source files. Existing architecture documentation also states that the static preview migration/configuration is not production-verified. Confirm current applied migration state, each edge, auth boundary, data contract, and failure path during the detailed audit.

## Transformation checklist

### 1. Architecture and codebase audit
- [~] Map App Router routes, API handlers, server actions, middleware, shared libraries, integrations, queues, tests and workflows.
- [ ] Inspect the runtime repository's actual workflow files, runner scripts, permissions, artifact handling, callback contracts and retention.
- [ ] Trace critical user journeys from UI through auth, API, database, provider and persisted result.
- [ ] Inventory abandoned/duplicate implementations, dead code, type drift, provider fallbacks, TODOs and unverified UI states.
- [ ] Classify each finding Critical / High / Medium / Low / Improvement; link each finding to file, evidence, risk and test.
- [ ] Maintain an implementation log and architecture/dependency diagram based on verified edges.

### 2. Branding migration
- [x] Confirmed canonical SEO constants and PWA manifest use Braverton; removed the non-canonical structured-data alias `Braverton OS` from the organization schema.
- [x] Updated the current technology-stack guide and runtime handoff content to Braverton terminology and corrected their provider/runtime descriptions while preserving legacy filenames for inbound links.
- [x] Added `tests/braverton-branding-regression.test.mjs` to guard the canonical SEO title, metadata template, organization schema, and PWA manifest brand.
- [~] Full rendered-page and email-template branding sweep remains incomplete; source-wide historical report names/content are not blindly rewritten.
- [ ] Scan both repositories for LeonardX, Leonard X, Leo OS, LEO OS, LeoOS, LEOOS, legacy slogans and stale user-facing labels.
- [ ] Review routes, navigation, admin/owner surfaces, metadata, Open Graph, SEO, PWA manifest, structured data, emails, notifications, errors, prompts, docs and logs.
- [ ] Change user-facing product identity to Braverton while preserving repository names, migration identifiers, environment variable names, API compatibility and historical records where necessary.
- [ ] Add a regression scan that distinguishes user-facing copy from compatibility-sensitive identifiers; review every match rather than blind-replacing.
- [ ] Verify rendered public and authenticated experiences, not just source text.

### 3. Bram and specialist system
- [~] PR #63 implements central delegation, plan-gated specialist selection, bounded child runs, partial failure handling, parent/child audit metadata and MCP request forwarding.
- [ ] Validate every specialist against real tool capability, permission scope, task ownership, context access and measurable output; retire no feature merely to simplify the registry.
- [ ] Add durable queue lifecycle, timeout, cancellation, bounded retry and lease recovery where absent.
- [ ] Add project-scoped memory/context with ownership, retention and user controls; distinguish user-approved memory from inferred context.
- [ ] Add structured output contracts, evidence references, usage attribution, agent health and trace correlation.
- [ ] Add live platform intelligence with separate customer and owner scopes. Every health, deployment, migration, usage, error, queue, integration and Market answer must come from authorized live records.
- [ ] Verify failure reporting and prevent claims of execution without tool/provider results.

### 4. Website builder and full-stack builder
- [~] Existing project import, ZIP/GitHub flows, workspace IDE, split-screen Bram builder and preview integration are present in the source/test inventory.
- [ ] Test normal multi-page websites separately from database-backed full-stack apps; preserve both experiences.
- [ ] Verify page/route creation, navigation, responsive layouts, themes, content editing, forms, animation, image assets, SEO, accessibility and metadata.
- [ ] Verify auth, roles, database CRUD, APIs, server actions, storage, email/notifications, payments, admin, analytics, search, webhooks and scheduled jobs against real test services.
- [ ] Verify targeted edits preserve unrelated files and existing project behavior.
- [ ] Verify project import excludes secrets, unsafe files and generated artifacts; test continuing work in imported repositories.
- [ ] Improve unified workspace only where evidence identifies a usability gap: Bram chat, preview, file explorer/editor, terminal where actually supported, logs, browser tests, console/network diagnostics, GitHub and deployment history.
- [ ] Do not present unsupported terminal, browser, preview or full-stack capabilities as available.

### 5. Build / preview / publish pipeline
- [~] Cloudflare static preview job claim, heartbeat, lease renewal, bounded retry and result verification routes exist in the application; the current documented target is Cloudflare Pages, not the requested Cloudflare Workers runtime.
- [ ] Trace queue producer, SQL claim function, GitHub Actions dispatch, actual Pages deploy runner, callback signing, preview URL health check and cleanup.
- [ ] Decide and implement the requested Cloudflare Workers preview architecture only after a concrete technical design; preserve the existing static Pages preview as a separate supported path until migration is tested.
- [ ] Verify each lifecycle status and transition: Pending, Queued, Running, Completed, Failed, Cancelled, Retrying, Awaiting approval.
- [ ] Test stuck-queue recovery, expired leases, worker crash, duplicate callbacks, retry exhaustion, timeout, project isolation and resource limits.
- [ ] Confirm preview is not marked deployed until its generated URL passes a real health check.
- [ ] Trace Vercel production publishing, commit association, environment validation, provider status, domain readiness, rollback and approval gate.
- [ ] Keep preview and production provider paths separate; never silently promote preview to production.

### 6. Supabase database and security
- [ ] Inventory every migration and compare local migration history with remote applied state only through approved read-only access.
- [ ] Inventory tables, views, triggers, indexes, RLS policies, grants, functions, SECURITY DEFINER search paths and exposed schemas.
- [ ] Verify ownership isolation for projects, files, orders, messages, credentials, billing and agent runs.
- [ ] Verify role separation for anonymous, authenticated, customer, seller, admin, owner and service-worker identities.
- [ ] Review atomicity/idempotency for credits, payment confirmation, refunds, payouts, order state, prepaid plan access and background jobs.
- [ ] Run Supabase advisors and auth/authorization tests in a non-production environment.
- [ ] Add migration dry-run and rollback/recovery documentation. No destructive or production migration without explicit approval and recovery plan.

### 7. Developer experience
- [ ] Add reliable file-level diffs, change rationale, checkpoint/rollback, branch/commit/PR status and test evidence to task results.
- [ ] Verify lint, typecheck, unit, integration, E2E, API, migration, security and performance workflows.
- [ ] Report exact changed files, commit, checks, failures, preview health and deployment state.
- [ ] Make advanced controls optional without hiding them from developers who need them.

### 8. Braverton Market and business
- [~] Existing Paystack webhook signature verification and event idempotency patterns are present in the inspected code.
- [ ] Audit listing, seller verification, buyer/seller messaging, order state, delivery references/status, delivery fee, reviews, disputes, refunds, reconciliation, payout accounting, affiliate, dropshipping, supplier onboarding and moderation.
- [ ] Verify checkout remains disabled when webhook, reconciliation, security or payout controls are incomplete.
- [ ] Test Paystack sandbox initialization/verification/webhook/refund paths without moving real money.
- [ ] Reconcile user dashboard and owner analytics for payment, token, AI usage, credits and prepaid access records.
- [ ] Preserve existing Braverton Market; do not create a duplicate marketplace.

### 9. Productivity and automation
- [ ] Inventory tasks, reminders, calendars, saved research, checklists, notifications and workflow schedulers.
- [ ] Verify persistent job records, scheduled time, worker execution, lease/lock, deduplication, retries, terminal failure and delivery logs.
- [ ] Test actual notification delivery in staging; do not infer delivery from queue insertion.

### 10. Integrations and MCP
- [~] PR #63 addresses MCP request context propagation and request-scoped tool registration.
- [ ] Inventory GitHub, Supabase, Vercel, Cloudflare, Paystack, email, OAuth and customer MCP connections.
- [ ] Verify encrypted credential storage, OAuth scopes, token refresh, expiry, revocation, connection tests and health status.
- [ ] Ensure tools are offered only when connected, authorized and available to the current user.
- [ ] Test MCP discovery, invocation, approval/resume, context forwarding, idempotency, project scoping and actionable tool errors.

### 11. Monitoring and operations
- [~] Existing operational monitoring wrappers and Bram worker execution events are present in inspected files.
- [ ] Inventory health endpoints, structured logs, correlation IDs, alerting, incident history and retention.
- [ ] Verify database, Gemini, queue, Cloudflare, Vercel, GitHub, payment webhook, email and automation health from real checks.
- [ ] Model online/degraded/unavailable/disconnected/rate-limited/task-failed distinctly.
- [ ] Ensure dashboards never show green without a successful, recent check.

### 12. Competitive research and differentiation
- [x] Added a dated first-party capability/pricing snapshot for Lovable, Bolt.new, v0, Replit, Cursor, Windsurf/Devin Desktop, Claude Code, Base44, Webflow and Framer in `docs/COMPETITIVE_INTELLIGENCE_2026-11-29.md`.
- [x] Added attributed community anecdotes and a differentiation/benchmark programme; no competitor ranking is claimed because equivalent hands-on benchmarks have not yet been run.
- [~] Attributed Reddit discussions are included as anecdotal examples. X, Hacker News, GitHub issues and YouTube have not yet been systematically sampled.
- [x] Recorded competitor strengths, source limitations, and Braverton opportunities without asserting unsupported competitor weaknesses.
- [ ] Prioritize differentiated features by evidence of demand, technical feasibility, cost and business value: persistent project intelligence, specialist coordination, evidence-based execution, build-to-production workflow, operational awareness, cost transparency, recovery, portability and continuous improvement.

### 13. UI/UX and accessibility
- [ ] Audit mobile, tablet and desktop navigation, workspace, dashboard, admin, forms, tables, charts, dialogs, loading/empty/error states, keyboard navigation and accessibility.
- [ ] Fix measured usability defects; avoid redesigning functioning pages without a demonstrated improvement.
- [ ] Verify website and full-stack workspaces remain approachable for beginners and efficient for advanced developers.

### 14. Verification and release
- [ ] Run dependency install, lint, full tests, typecheck and production build on the exact final PR head.
- [ ] Run non-production integration tests for website, full-stack, agents, preview, deployment, Market, payments, automation and monitoring.
- [ ] Record CI run IDs, commit SHAs, logs, skipped tests and external checks not possible in CI.
- [ ] Review migration inventory and dry-run output; do not apply to production.
- [ ] Provide known limitations, blockers, production readiness and prioritized remaining roadmap.
- [ ] Keep PR draft/unmerged until owner review and explicit approval.

## Current known blockers / constraints

1. The latest completed CI run before commit `99d871f` failed TypeScript; the fix is committed but a new CI result is pending.
2. The private runtime repo is a GitHub Actions runner repository, not yet established as a Cloudflare Worker runtime. Its actual file tree and workflow need inspection before runtime changes.
3. Repository access alone does not provide production Supabase advisor results, remote migration state, live Paystack sandbox evidence, Gemini quota, Vercel deployment health, Cloudflare account health, or email delivery evidence. Use authorized staging/live checks; otherwise mark these as unverified.
4. Production credentials and customer data must not be copied into PR documentation or exposed in test logs.
5. The requested transformation spans multiple independent systems. Implement in small commits with CI and explicit evidence; do not claim all success criteria complete from a documentation commit.

## Change log

- 2026-11-29: Initial evidence ledger created after inspecting PR #63, application package/README, Bram manager/registry, Cloudflare preview worker/result routes, Paystack webhook, Supabase local config and private runtime README.
- 2026-11-29: Fixed two TypeScript errors in `lib/agents/manager.ts` (commit `99d871fb33daf1a514573b5cf970f2b1eceaa48d`). Awaiting new CI verification.
