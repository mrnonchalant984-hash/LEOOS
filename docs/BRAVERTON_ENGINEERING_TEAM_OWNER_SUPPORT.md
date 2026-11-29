# Braverton engineering, team, owner-control and support implementation ledger

Branch: `fix/bram-agent-orchestration-p0-p2` (PR #63)
Companion runtime branch: `feat/braverton-runtime-transformation`
Status: **implementation expanded; database migrations applied to connected Supabase project; end-to-end release verification still open**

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


## Implementation added to PR #63 (in progress; not production-ready)

The following real code has now been added on the PR branch:

- Additive migration `supabase/migrations/20261129120000_braverton_owner_teams_support.sql`: owner entitlement history, internal team/member/agent/project tables, extension of existing marketplace support tickets, conversation messages, internal notes, notifications and Web3Forms delivery events. New tables have RLS enabled and client-role grants revoked; service-role access is used only behind server routes.
- `lib/plan-access.ts`: active owner-granted entitlement overrides now take precedence over paid subscription rows; expired/revoked overrides are excluded. Overrides do not create or modify payment records.
- `app/api/admin/entitlements/route.ts` and `app/admin/entitlements/page.tsx`: owner-only account search, manual plan assignment with reason/expiry, revocation and visible no-checkout behavior.
- `app/api/admin/teams/route.ts` and `app/admin/teams/page.tsx`: owner-only internal team creation, explicit virtual/physical location, membership, leadership, registered-agent and project assignments.
- `app/api/support/tickets/route.ts`, `app/api/support/messages/route.ts`, `app/api/admin/support/route.ts`, `app/support/page.tsx`, and `app/admin/support/page.tsx`: customer ticket submission/listing, persisted two-way messages, owner support queue, status/priority updates and internal notes. New ticket notification uses the configured Web3Forms access key; ticket persistence is independent of email confirmation. In-app replies are explicitly not described as email replies.
- `app/api/admin/engineers/route.ts` and `app/admin/engineers/page.tsx`: owner-only inventory of all 63 registered agent definitions and declared capabilities. The interface marks all connectivity as **not verified** until real safe probes are implemented; it does not claim that registry declarations are connected tools.
- Main chat and voice system prompts now distinguish the verified owner identity from an ordinary account. Both use the existing server-side owner check; user text cannot grant authority.
- Owner Control Center navigation links to engineer connectivity, entitlements, internal teams and support.
- `tests/braverton-owner-teams-support.test.mjs` adds static regression checks for these boundaries.

### Remaining acceptance blockers

- Safe live connectivity probes and per-agent tool-executor mapping have not yet been implemented. The 63-agent inventory is real; verified live connectivity remains unproven.
- The private runtime repository has not yet received coordinated runtime changes. Current runtime is still the existing ephemeral GitHub Actions execution model.
- Internal team UI/API still needs richer edit/leadership workflows, team task/activity reporting and full membership authorization tests.
- The entitlement resolver and owner API need integration tests against a real test database, including expiry, revocation, concurrent assignment, feature limits and every server-side plan gate.
- Support needs verified Web3Forms delivery against the configured key, retry worker/scheduler, attachment handling (not implemented), full customer/admin notification testing, support-admin role support, refund-review workflow and RLS isolation tests.
- Owner recognition requires authorized and unauthorized account integration tests across chat and voice.
- No database migration has been applied to production. No real email notification has been sent from this development workflow.
- Latest PR CI/build checks must pass on the final head before the code can be considered release-candidate ready.

These are explicitly outstanding. Do not treat the implementation ledger or static tests as proof of end-to-end production readiness.


## Verified update — 2026-11-29 (PR #63 continuation)

### Tavily-backed Bram research
- Extended `lib/ai/web-search.ts` to use Tavily Search and Tavily Extract with the existing server-only `TAVILY_API_KEY`; no alternate paid provider or frontend key exposure was introduced.
- Search uses advanced depth, bounded results and a news topic for recent/current queries. Tavily rate limits and exhausted allowance fail explicitly; transient provider failures receive one bounded retry.
- `app/api/research/route.ts` accepts URL-only requests, preflights supplied URLs through the existing DNS-pinned public fetcher (including redirect validation), then uses Tavily Extract on the validated final public URLs. The existing bounded same-site crawler remains as supplemental retrieval/fallback and respects robots.txt.
- `app/api/chat/route.ts` classifies a supplied URL as a read-only research task even without additional words. `web_research` now accepts either a question, URLs, or both inside Bram's normal tool flow.
- Search and extraction outputs are treated as untrusted source data; research synthesis can cite only retrieved source URLs. Safe execution telemetry records counts and duration, not API credentials or raw user content.
- Added mocked adapter tests and static regression tests. **A live Tavily search and live supplied-URL extraction have not been run from this workflow because the production secret is not exposed to this repository session.** Configure/verify the existing server secret and test from the Braverton chat before claiming live-provider readiness.
- Specialist access remains capability-gated by each agent's `web_search` permission; it is not granted merely because an agent is registered.

### Team management and reporting
- Added `braverton_team_tasks` and `braverton_team_activity` with status, priority, optional member/registered-engineer assignment, due dates, and an activity timeline.
- Added owner-only task CRUD/status API at `app/api/admin/teams/tasks/route.ts` and task/activity reporting UI in `app/admin/teams/page.tsx`.
- Task assignment validates that a person or engineer already belongs to the selected team. Team task updates are audited to the team's activity timeline.

### Support operations
- Added an authenticated Web3Forms retry endpoint at `app/api/cron/support-email-retries/route.ts`, with bounded batches, idempotent attempt updates, exponential backoff and a five-attempt cap.
- Added `.github/workflows/braverton-support-email-retries.yml` for scheduled/manual execution. The repository must have `CRON_SECRET` configured and `BRAVERTON_APP_URL` set as a repository variable (or use the documented Braverton app URL); the workflow is not live until those settings and deployment are present.
- Admin replies and ticket status/assignment changes create customer notification records. Ticket conversations remain in-app; notifications are not represented as email delivery.

### Database migration and RLS verification
- Applied the owner/team/support migration to the connected healthy Supabase project. Its recorded database version is `20261129151418`.
- Applied the team task/activity migration to the same project. Its recorded database version is `20261129151708`.
- The two migration filenames in this branch have been aligned to those exact applied database versions to avoid migration-history drift.
- Verified all nine newly added owner/team/support tables and the two task/activity tables have RLS enabled. Direct `SELECT` privileges are false for both `anon` and `authenticated`; service-role `SELECT` is true. The application accesses them only through authenticated server routes.
- Supabase Security Advisor reports the existing project-wide informational `rls_enabled_no_policy` baseline and pre-existing warnings for mutable function search path, publicly executable security-definer functions and leaked-password protection. The newly added service-mediated tables intentionally have no client policies because all client grants are revoked; this is not a cross-account end-to-end API test.
- Cross-account tests using two real authenticated customer sessions, owner/non-owner account integration tests, and a live Web3Forms delivery test remain to be run. Do not treat SQL privilege checks or static tests as substitutes for those tests.

### Remaining release blockers
- Run the complete PR CI suite, typecheck and production build on the final branch head.
- Verify the real Tavily key with live general search, technical search, direct URL extraction and an inaccessible URL from Bram chat.
- Verify Web3Forms delivery and the retry workflow with configured secrets.
- Complete real two-account support isolation tests and owner/non-owner authorization tests.
- Complete safe live connectivity probes and per-agent executor mapping for the 63 registered engineer definitions; registry inventory is not live connectivity.
- Add or verify full support-admin role provisioning, attachments and customer notification UI. Refund review remains a manual workflow and must not initiate payments.
- Verify all effective-plan feature gates and concurrent/expiry/revocation behavior against authenticated test accounts.
- PR #63 remains draft, unmerged and undeployed. Database schema migrations have been applied to the connected Supabase project as explicitly requested; application code has not been merged or deployed.


## Support staff, attachments, refund reviews and real integration mapping — 2026-11-29

### Support staff authorization and management
- Added `requireSupportStaff`, which accepts the configured verified owner or a profile whose database role is exactly `support_admin`. Owner access continues through the existing owner-email/DB-role and trusted-device checks.
- Added an owner-only grant/revoke endpoint that resolves an existing Braverton account by email, refuses to alter the owner, and records every role change with actor, previous/new role and reason.
- Support administrators can read the support queue, view customer conversations, assign tickets, add internal notes, reply in-app and update ticket statuses/priorities. The owner-only role management panel is not exposed to support administrators.
- Support staff role events are stored in a private RLS-enabled table. Direct anon/authenticated table access is revoked.

### Private ticket attachments
- Created a private `support-attachments` bucket with an 8 MiB object limit and allowlisted PNG/JPEG/WEBP/PDF/plain-text content types.
- Added owner/customer/support-staff ticket authorization, short-lived signed upload URLs, content-signature verification, a maximum of 10 registered attachments per ticket, private metadata records and authenticated download streaming with `nosniff` and attachment disposition.
- Customer and support-admin UIs can upload and download ticket attachments. The storage bucket is not public and storage object access is mediated through the authenticated API and signed upload token.

### Refund review workflow
- Refund-category ticket creation now requires amount, currency and reason, with an optional payment reference. The request is stored separately from payment records.
- Support staff can mark a request under review, approve it for manual processing or decline it, with a decision note.
- Every request and staff decision is recorded in `support_refund_review_events`; an unaudited staff update is rolled back.
- Customer notifications and customer-visible review status are included. **No Paystack refund, payment or money movement is initiated by this workflow.** Manual processing must be separately verified by an authorized human.

### Engineer capability-to-executor mapping and live probes
- Added a central capability map for the registered specialist definitions. Each declared capability identifies its provider/executor, access mode and safe probe (where one exists).
- Unimplemented/sensitive capabilities such as generic web automation, external form submission and shopping are explicitly shown as unmapped/blocked rather than being reported as connected.
- Added an owner-only probe endpoint and UI for read-only Supabase, private storage, Tavily Search, minimal Gemini generation, GitHub App repository access and Vercel project metadata checks.
- Web3Forms and Paystack are configuration-only checks: no email is sent and no transaction/refund is attempted. Customer-specific CRM, email, calendar and analytics connectors still require their own authorized connection checks.
- The GitHub Actions runtime probe first checks the private workflow metadata, then queues a separate ephemeral Chromium healthcheck. The runner launches headless Chromium against a local static page, verifies the page title/content, returns a signed bounded result and is discarded. The Gemini API key is not injected into the healthcheck operation.
- The dashboard distinguishes a queued runner check from a healthy completed runner check. It only marks the runtime healthy after the signed callback reports a successful Chromium verification.

### Applied database changes and access verification
- `braverton_support_staff_attachments_refunds_integrations` — recorded version `20261129184403`.
- `enable_private_runtime_browser_healthchecks` — recorded version `20261129184644`.
- `support_refund_review_history` — recorded version `20261129184943`.
- Verified all five new tables (`support_staff_role_events`, `support_attachments`, `support_refund_reviews`, `braverton_integration_probe_runs`, `support_refund_review_events`) have RLS enabled; anon/authenticated SELECT privileges are false and service-role SELECT is true.
- Verified `support-attachments` is private, has an 8 MiB limit and the five allowed MIME types.
- Verified `private_runtime_jobs.kind` now accepts the existing `browser` job kind for the healthcheck operation.

### Verification boundary
- Database schema, RLS flags, direct table privileges, bucket privacy/limits and the runtime kind constraint were checked against the connected Supabase project.
- Live Tavily, Gemini and Vercel probes have not been run from the deployed Braverton application. The new owner dashboard can run them after the application code is deployed.
- The ephemeral Chromium runner healthcheck has not yet been dispatched from the updated Braverton application; its workflow and API dispatch mapping are in place.
- Real customer/support-admin two-account tests, role grant/revoke using real accounts, upload/download tests with actual files, and the full refund-review notification journey remain acceptance tests.
- The Braverton PR remains draft and unmerged. The runtime repository workflow was updated on its private main branch; no Braverton production deployment or PR merge was performed.


### Profile authority hardening
- Database inspection found `public.profiles` had RLS enabled with no client policies but broad table/column grants to `anon` and `authenticated`. No client access was effective while RLS had no policies, but those grants were unnecessary and risky for a table containing the role and 2FA secrets.
- Applied `lock_down_profile_client_access` at migration version `20261129185617`, revoking all direct table privileges from `PUBLIC`, `anon` and `authenticated`. The server `service_role` retains access for authenticated API routes.
- Verified after migration: anon/authenticated SELECT, INSERT and UPDATE are false; service-role SELECT and UPDATE remain true. Owner-managed support-admin provisioning therefore cannot be performed by direct browser profile writes.


## Final follow-up state — 2026-11-29
- Capability registry comparison found no unclassified capability names in the 63 registered engineer definitions. Each capability now has an executor/provider mapping; intentionally unsupported actions are explicitly marked unmapped/blocked.
- The integration dashboard includes manual-verification states for customer-authorized email/calendar/CRM/analytics connectors and Google video generation. The Gemini probe verifies only minimal text generation; it does not certify image, audio, computer-use or video paths.
- The profile access lockdown migration is applied and verified. Direct anon/authenticated SELECT/INSERT/UPDATE against `profiles` are false; service-role SELECT/UPDATE remain true.
- General CI run #1111 was cancelled during subsequent branch updates before `npm run verify`, typecheck or production build. Docker Image CI #886 completed successfully. A new full CI run is required on the final branch head.
