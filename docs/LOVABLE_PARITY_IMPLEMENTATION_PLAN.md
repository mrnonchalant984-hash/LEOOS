# Lovable capability parity programme

Status: implementation plan; not a claim of feature completion.
Target branch: feat/lovable-parity-foundation
Baseline inspected: public main branch, 7 Dec 2026.

## Baseline evidence

- The workspace preview UI already has desktop/mobile viewports, element selection messages, revision/history controls, and a source-edit handoff to Bram.
- The preview API persists and reads Cloudflare preview jobs, but its current publishing path validates a constrained set of static assets. The UI and route must not present this as a full persistent Next.js/server runtime.
- The Cloudflare preview configuration is gated by an enable flag, Pages project name, and cron secret.
- The browser-agent adapter explicitly rejects persistent sessions, interactive approvals, continuation, and session deletion. It queues bounded hosted jobs instead.
- Gemini tool execution has bounded multi-turn calls and transient provider retries. Tool execution is request-local in the inspected provider registry; durable replay/recovery must be verified and implemented at the orchestration/persistence boundary.
- Agent manager persists a single execution metadata object on agent_runs. That is useful diagnostics, but is not yet evidence of a complete append-only, replayable event history.
- GitHub sync and revision/history affordances exist in the preview component; end-to-end two-way sync and conflict handling still need tests before parity can be claimed.

## P0 — close core product gaps

### 1. Persistent full-stack preview runtime
- Add isolated per-workspace runtime environments for supported frameworks, beginning with Next.js.
- Preserve files, process state, environment configuration, runtime logs, and preview URL across refreshes.
- Support install/start/build lifecycle, hot reload, health checks, timeout/idle cleanup, and recoverable job states.
- Keep static preview as an explicit fallback, never silently label it full-stack.
- Enforce per-user quotas, resource limits, network egress policy, and secret isolation.
- Acceptance: create a Next.js app with a server route and database-backed page; refresh the preview; verify server route, logs, and state persist; terminate/restart worker and recover; verify failure states are visible and accurate.

### 2. Direct visual editing
- Add a safe in-preview selection/edit overlay for text, spacing, typography, colour, sizing, alignment, and image replacement.
- Translate edits into scoped source diffs and design-token changes; never make a visual-only mutation that disappears on reload.
- Show diff, undo/redo, and explicit apply/revert; preserve responsive breakpoints.
- Validate message origin and payload schema; keep the sandbox boundary.
- Acceptance: edit a heading, button, spacing, and colour; reload preview and confirm persistence in source; verify undo/redo and mobile layout.

### 3. Real browser testing
- Build persistent, isolated browser sessions for authorized project previews.
- Support screenshot, navigation, click, typing, form validation, viewport changes, console and network diagnostics.
- Add explicit approval gates for sensitive actions; keep payments, destructive actions, and production publishing blocked unless separately authorized.
- Persist test steps, artifacts, errors, and reproducible run receipts.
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

## Current verified status

- Repository: mrnonchalant984-hash/LEOOS; default branch main; authenticated GitHub permissions include push/admin.
- Working branch created: feat/lovable-parity-foundation.
- This document records scope and acceptance gates only. It does not claim that any capability above has been implemented.
