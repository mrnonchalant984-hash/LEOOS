# Lovable capability parity programme

Status: implementation plan; not a claim of feature completion.
Target branch: feat/lovable-parity-foundation
Baseline inspected: PR #75 feature branch and private runtime repository, 7 Dec 2026.

## Baseline evidence

- The workspace preview UI already has desktop/mobile viewports, element selection messages, revision/history controls, and a source-edit handoff to Bram.
- The preview pipeline already supports both bounded static assets and Next.js source builds through OpenNext on Cloudflare Workers. It queues project-scoped jobs, deploys a deterministic Worker URL, health-checks it, captures runtime logs on failures, and persists lease/retry state. This is more than static-only hosting. However, no evidence yet proves hot reload, persistent development processes, user-managed runtime environment bindings, durable application data across rebuilds, or end-to-end Next.js server-route/database behavior in the connected Cloudflare account.
- The Cloudflare Worker preview configuration is gated by an enable flag, Worker name prefix, and cron secret; the scheduled GitHub Actions worker also needs Cloudflare account/token secrets. Runtime availability and applied migration state must be verified before enabling it.
- The browser-agent adapter explicitly rejects persistent sessions, interactive approvals, continuation, and session deletion. It queues bounded hosted jobs instead.
- Gemini tool execution has bounded multi-turn calls and transient provider retries. Tool execution is request-local in the inspected provider registry; durable replay/recovery must be verified and implemented at the orchestration/persistence boundary.
- Agent manager persists a single execution metadata object on agent_runs. That is useful diagnostics, but is not yet evidence of a complete append-only, replayable event history.
- GitHub sync and revision/history affordances exist in the preview component; end-to-end two-way sync and conflict handling still need tests before parity can be claimed.

## P0 — close core product gaps

### 1. Complete the existing full-stack preview runtime
- Preserve and harden the existing OpenNext-to-Cloudflare-Workers Next.js build/deploy path; do not replace it with a static-only implementation.
- Add a real staging fixture with a dynamic server route, server-rendered data, and a safe database-backed test flow; verify actual Cloudflare runtime behavior before claiming full-stack support.
- Define secure per-project runtime bindings for non-secret preview configuration and explicitly approved test-only secrets; never copy production service-role keys or user credentials into public preview source or build logs.
- Add preview refresh/version semantics, deployment/build history, runtime diagnostics surfaced in the workspace UI, and deterministic cleanup/rollback for obsolete preview Workers.
- Evaluate hot reload separately: current jobs build and deploy a project-scoped Worker, but a persistent development process is not established by this architecture. Add it only with an isolated sandbox and explicit resource/egress limits.
- Keep static preview as an explicit supported fallback, never silently label it a full-stack runtime.
- Enforce per-user quotas, resource limits, network egress policy, and secret isolation.
- Acceptance: deploy a Next.js fixture with a dynamic route and a test-only database connection; verify SSR, route handlers, refresh behavior, logs, and data isolation; redeploy and roll back; confirm cleanup, lease recovery, and truthful failed/pending/deployed states.

### 2. Direct visual editing
- Current first slice: selected elements can receive immediate live style changes in the sandboxed preview for colour, padding, and font family. Saving creates a validated, revisioned `braverton-visual-edits.css` source override and queues a fresh preview; supported entrypoints are Next.js App Router layouts, existing Pages Router `_app`, and root `index.html`.
- Expand the safe in-preview editor to text, sizing, alignment, image replacement, richer design tokens, and undo/redo for individual visual edits.
- Keep translating edits into scoped source diffs; never make a visual-only mutation that disappears on reload.
- Show diff, undo/redo, and explicit apply/revert; preserve responsive breakpoints.
- Validate message origin and payload schema; keep the sandbox boundary.
- Acceptance: edit a heading, button, spacing, and colour; reload preview and confirm persistence in source; verify undo/redo and mobile layout.

### 3. Real browser testing
- Build persistent, isolated browser sessions for authorized project previews.
- Support screenshot, navigation, click, typing, form validation, viewport changes, console and network diagnostics.
- Add explicit approval gates for sensitive actions; keep payments, destructive actions, and production publishing blocked unless separately authorized.
- Persist test steps, artifacts, errors, and reproducible run receipts.
- Current first slice: Bram can now target a project ID and the server resolves that project's latest successfully deployed preview after checking the caller's project read access. The preview hostname becomes the entire allowlist; a caller cannot widen it with `allowed_domains`. Public-site research remains a separate URL-based mode.
- Current runtime diagnostics capture bounded console errors, uncaught page errors, failed requests, HTTP errors, viewport metadata, and screenshot status. Secret redaction patterns were corrected and regression assertions added.
- New browser-testing slice on PR #75 and companion runtime PR #5: up to 20 deterministic assertions (`url_contains`, `title_contains`, visible/not-visible text, selector visibility, minimum selector count); bounded responsive viewport requests; failed assertions produce failed job status; final JPEG screenshots are persisted in private `leo-files` storage and exposed through one-hour owner-scoped signed URLs; an owner-scoped browser-history API and Bram history tool list recent runs and evidence; the workspace preview now has a Browser test history panel with assertion summaries, sanitized action-step summaries, and screenshot links.
- Still missing: persistent interactive/resumable browser contexts, a per-step screenshot capture and a dedicated relational test-step event model, and safe interactive approval/resume. Current jobs still run in ephemeral GitHub-hosted runners.
- Acceptance: run a scripted flow against a test app, capture desktop/mobile screenshots, assert form behavior, report console/network errors, and resume a paused safe session.

### 4. Durable Bram execution
- Persist append-only run events: plan, tool call, tool result, retry, checkpoint, artifact, approval, and final response.
- Store provider conversation checkpoints with balanced function-call/function-response pairs.
- Retry only transient, idempotent operations; require idempotency keys for writes.
- Recover interrupted runs without repeating completed side effects; expose partial failure and next safe action.
- Require evidence-backed completion receipts (changed files, commit, tests, preview URL, deployment ID as applicable).
- Acceptance: simulate provider 503/502 after multiple tool calls; recover from persisted checkpoint; verify no duplicate write and a truthful final response.

## P1 — match the broader Lovable workflow

### 5. Plan mode and parallel drafts
- Offer plan-before-edit, scoped implementation steps, impact summary, and approval for risky changes.
- Generate independent project drafts/branches and compare previews/diffs.
- Coordinate specialists with explicit ownership, permissions, shared project context, and conflict detection.
- Acceptance: create two drafts from one brief, compare them, select one, and merge only after checks.

### 6. GitHub and project portability
- Verify import/export for ZIP and GitHub, branch-aware two-way sync, conflict detection, safe PR creation, and rollback.
- Make GitHub connection health and permission failures explicit.
- Acceptance: import an existing repository, edit in Braverton, create a branch/PR, pull a remote change, resolve a conflict, and export a complete archive.

### 7. Security and quality
- Add dependency and secret scanning, static analysis, auth/RLS review, migration checks, and actionable remediation.
- Distinguish findings from fixes; never silently alter production policies or data.
- Acceptance: intentionally introduce test vulnerabilities and confirm accurate findings, safe suggested patches, and passing regression tests after approval.

### 8. Collaboration and project operations
- Add project roles, shared workspaces, activity history, review/approval, version checkpoints, rollback, deployment status, domains, and post-launch health.
- Keep production operations separate from preview operations and require explicit approval for production mutations.
- Acceptance: invite a test collaborator with restricted role, review a change, rollback a revision, and inspect deployment health.

## Release gates

- Each capability ships behind a feature flag until its acceptance tests pass.
- Run unit, integration, security, accessibility, and browser E2E tests.
- Require five consecutive green CI runs on the release candidate before production.
- Verify staging with real connected services; do not use fabricated jobs, preview URLs, deployment records, or success states.
- No production migration, merge to main, or deployment is included in this programme branch without separate explicit approval.

## Current verified status (7 Dec 2026)

- Repository: mrnonchalant984-hash/LEOOS; default branch main. Current implementation branch: `fix/bram-markdown-mobile-ui` (PR #75).
- Browser access is available to authenticated users, with per-user rate limits and user-scoped runtime jobs. Anonymous access remains denied.
- Browser assertions and viewport settings are validated server-side and in the trusted runner. Assertion failures make the run fail. Final screenshots are stored privately and exposed only through short-lived signed URLs after owner-scoped job checks. Bram can query recent browser test history.
- The browser tool supports project-scoped testing of the latest successfully deployed preview, guarded by project read access and a hostname-only allowlist. Public-site inspection remains separately supported.
- The private runtime runner records bounded console, page, request, and HTTP diagnostics; supports deterministic assertions and responsive viewport bounds; persists a final JPEG screenshot privately for each run; and exposes screenshot links and assertion summaries in the project preview's Browser test history panel. Signed screenshot access and an account-scoped browser history API are implemented. The diagnostic redaction regexes have regression coverage.
- Direct visual editing now supports immediate in-preview colour, padding, and font-family changes plus revisioned CSS source overrides for supported project entrypoints. Text and image edits still go through Bram; richer visual property coverage and per-edit undo/redo remain outstanding.
- The existing OpenNext/Cloudflare Worker preview pipeline is retained. Full-stack SSR/database behavior, project environment bindings, rollback, and cleanup still require connected staging proof.
- Durable replay/recovery, plan mode/parallel drafts, robust GitHub conflict resolution, integrated security/quality scans, and expanded collaboration/operations remain incomplete.
- These are implementation slices, not Lovable parity. No merge, production migration, or production deployment is included.
