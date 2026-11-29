# Braverton engineering, team, owner-control and support implementation ledger

Branch: `fix/bram-agent-orchestration-p0-p2` (PR #63)
Companion runtime branch: `feat/braverton-runtime-transformation`
Status: **audit started; implementation not yet complete; not production-ready**

This ledger records verified repository facts and acceptance gates. A UI, registry entry, schema object, or queued job is not treated as a working capability until its server-side execution path and authorization are tested.

## Repository boundaries verified on 2026-11-29

- The application repository contains the agent registry and orchestration (`lib/agents/registry.ts`, `lib/agents/manager.ts`), agent entitlement lists (`lib/agents/entitlements.ts`), owner authentication (`lib/auth.ts`), and effective plan resolution (`lib/plan-access.ts`).
- The application currently exposes `/support`, but it is a documentation/contact landing page, not a ticket conversation workspace.
- `app/api/store/support/route.ts` reads and creates rows in `marketplace_support_tickets`. It is customer-scoped for GET and authenticated/rate-limited for POST, but it does not implement general support categories, ticket messages, administrator replies, assignments, internal notes, in-app notifications, Web3Forms delivery or email delivery event tracking.
- `/team` currently describes customer organization roles. It is not a physical Braverton workforce/team directory or team-management workspace.
- `app/admin/agents` and `app/api/admin/agents` expose agent execution history to the verified owner, but do not prove every registry entry has all required real integrations.
- `getEffectiveUserPlan` currently derives the plan from an active `subscriptions` row (with an owner unlimited special case). A separate owner-managed, auditable entitlement override is not yet implemented in that resolver.
- Owner verification in `lib/auth.ts` fails closed unless both the configured `OWNER_EMAIL` and database profile role `owner` match. When two-factor verification is enabled, `requireOwner` also requires a trusted device.
- The private runtime repository currently provides finite GitHub Actions jobs for workspace/LeoCode/skill/repository/browser workloads. It is not a persistent agent host, and it does not contain the application's specialist registry, team system, billing authorization or support system.

## Six implementation workstreams

### 1. Engineer connectivity and least-privilege capability registry
- [ ] Enumerate every actual application and runtime engineer/agent definition; report the real count, not an assumed 62.
- [ ] Build a capability matrix from registry definitions to registered tool executors and real provider/runtime integrations.
- [ ] Centralize capability metadata and permission checks; reject unknown or unavailable capabilities.
- [ ] Add connection verification that executes safe read-only probes and records timestamp, result and diagnostic code.
- [ ] Verify project/repository context, Supabase access boundaries, execution history, delegation, retry, timeout and cancellation behavior.
- [ ] Remove or label UI capabilities whose backend tool is absent or disabled.
- [ ] Publish per-agent verified/missing capability evidence. A declared tool name alone is not proof of connectivity.

### 2. Physical team management
- [ ] Distinguish internal Braverton teams from customer organizations.
- [ ] Add configurable team identity, country/state/city and optional location fields; never infer or fabricate an office address.
- [ ] Add membership, leadership, AI engineer assignment, project/task assignment, permissions and audit history.
- [ ] Add owner-only team directory and team workspaces, with server authorization and RLS.
- [ ] Keep virtual teams valid without a physical address.

### 3. Owner-controlled plan entitlements
- [ ] Add an explicit owner override record with plan, optional expiry, reason, actor and timestamps.
- [ ] Resolve effective plan server-side with clear precedence and expiry semantics.
- [ ] Ensure feature gates, usage limits, agent entitlements and dashboard account summaries use the same effective plan.
- [ ] Add owner-only search/assign/revoke/history APIs and UI.
- [ ] Prove a manual Pro assignment does not create a payment, Paystack transaction or recurring subscription.
- [ ] Preserve payment and subscription history; never allow a customer to change their own override.

### 4. Verified Bram owner recognition
- [ ] Derive owner identity only from the authenticated Supabase user, verified email, database owner role and existing trusted-device policy.
- [ ] Pass a server-generated authority context to Bram; do not trust user text or model inference.
- [ ] Separate owner, limited administrator and ordinary customer permissions.
- [ ] Test both valid owner and non-owner accounts; a textual claim must not elevate privileges.

### 5. Customer support conversations
- [ ] Inspect and reuse the existing marketplace support ticket data where compatible; do not create a duplicate ticket store without a migration plan.
- [ ] Add ticket reference, category, priority, lifecycle status and safe customer metadata.
- [ ] Persist customer/admin messages, assignments, internal notes, notifications and email delivery events.
- [ ] Extend the customer Support page with ticket creation, history, replies and status.
- [ ] Send new-ticket notifications through the existing server-side Web3Forms access key only; do not expose it to the browser.
- [ ] Persist tickets even when email delivery fails; record provider confirmation/failure and support safe idempotent retry.
- [ ] Build owner/support-admin queue, filtering, assignment, response, internal notes and resolution/refund-review controls.
- [ ] Keep in-app conversation replies in Supabase; do not imply that a reply was emailed.
- [ ] Recording a refund decision must never initiate a payment or transfer.

### 6. Security, audit and release verification
- [ ] Add additive, reviewed migrations with RLS, least-privilege grants, indexes and rollback notes.
- [ ] Verify every API's authenticated identity, server-side role, ownership boundary, input validation and rate limits.
- [ ] Test cross-customer ticket isolation, unauthorized entitlement changes, fake-owner claims, untrusted engineer tools and team membership boundaries.
- [ ] Verify Web3Forms using a non-production ticket and provider response; never infer delivery from an HTTP request being attempted.
- [ ] Run unit, integration, typecheck, lint and production build checks on the final PR head.
- [ ] Keep all migrations unapplied in production, and keep PR #63 unmerged and undeployed until explicitly approved.

## Production-readiness gate

**Not yet production-ready.** The six workstreams above require implementation and evidence. The current application CI on PR head `78c7f0bde0496f7f61f52ecd568bace28d097e1c` passed on 2026-11-29 (run #1009), and Docker Image CI passed (run #784); this only verifies the code currently in that commit, not the additional work tracked here.

No production database migration, real customer notification, payment, merge or deployment is authorized by this ledger.
