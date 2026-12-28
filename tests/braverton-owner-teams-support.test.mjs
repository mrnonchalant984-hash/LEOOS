import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('owner plan overrides are resolved before paid subscription rows', () => {
  const resolver = read('../lib/plan-access.ts');
  const api = read('../app/api/admin/entitlements/route.ts');
  const migration = read('../supabase/migrations/20261129151418_braverton_owner_teams_support.sql');
  assert.match(resolver, /owner_plan_entitlement_overrides/);
  assert.match(resolver, /revoked_at/);
  assert.match(api, /requireOwner\(req\)/);
  assert.match(api, /payment_required: false, checkout_started: false/);
  assert.doesNotMatch(api, /paystack|initialize.*payment|checkout\s*\(/i);
  assert.match(migration, /owner_plan_entitlement_overrides/);
});

test('internal teams are separate, owner-authorized, and location values are explicit', () => {
  const migration = read('../supabase/migrations/20261129151418_braverton_owner_teams_support.sql');
  const api = read('../app/api/admin/teams/route.ts');
  const ui = read('../app/admin/teams/page.tsx');
  assert.match(migration, /braverton_teams/);
  assert.match(migration, /braverton_team_members/);
  assert.match(api, /requireOwner\(req\)/);
  assert.match(api, /No address is inferred/);
  assert.match(ui, /Virtual team/);
  assert.match(ui, /Team tasks and reporting/);
});

test('support tickets persist separately from Web3Forms delivery and replies remain in-app', () => {
  const migration = read('../supabase/migrations/20261129151418_braverton_owner_teams_support.sql');
  const submit = read('../app/api/support/tickets/route.ts');
  const messages = read('../app/api/support/messages/route.ts');
  const admin = read('../app/api/admin/support/route.ts');
  const customerUi = read('../app/support/page.tsx');
  const adminUi = read('../app/admin/support/page.tsx');
  assert.match(migration, /support_messages/);
  assert.match(migration, /support_internal_notes/);
  assert.match(migration, /support_email_events/);
  assert.match(submit, /marketplace_support_tickets/);
  assert.match(submit, /api\.web3forms\.com\/submit/);
  assert.match(submit, /emailSent/);
  assert.match(messages, /requireSupportStaff\(req\)/);
  assert.match(messages, /email_sent: false/);
  assert.match(admin, /requireSupportStaff\(req\)/);
  assert.match(customerUi, /\/api\/support\/tickets/);
  assert.match(adminUi, /\/api\/admin\/support/);
});

test('Bram owner context comes from verified server-side profile state', () => {
  const auth = read('../lib/auth.ts');
  const chat = read('../app/api/chat/route.ts');
  const voice = read('../app/api/voice/route.ts');
  assert.match(auth, /isPlatformOwner/);
  assert.match(auth, /profile\?\.role === 'owner'/);
  assert.match(chat, /VERIFIED PLATFORM AUTHORITY/);
  assert.match(chat, /isPlatformOwner\(ctx\?\.profile\)/);
  assert.match(voice, /VERIFIED PLATFORM AUTHORITY/);
});

test('owner navigation exposes the new management workspaces', () => {
  const admin = read('../app/admin/page.tsx');
  assert.match(admin, /\/admin\/entitlements/);
  assert.match(admin, /\/admin\/teams/);
  assert.match(admin, /\/admin\/support/);
});

test('team task and activity tables are private and owner-managed', () => {
  const migration = read('../supabase/migrations/20261129151708_braverton_team_task_activity.sql');
  const api = read('../app/api/admin/teams/tasks/route.ts');
  const ui = read('../app/admin/teams/page.tsx');
  assert.match(migration, /braverton_team_tasks/);
  assert.match(migration, /braverton_team_activity/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all .* from public, anon, authenticated/);
  assert.match(api, /requireOwner\(req\)/);
  assert.match(api, /must first be a member of this team/);
  assert.match(ui, /Team activity/);
});

test('support notification inbox and bounded Web3Forms retry workflow are server-authorized', () => {
  const notifications = read('../app/api/support/notifications/route.ts');
  const retry = read('../app/api/cron/support-email-retries/route.ts');
  const workflow = read('../.github/workflows/braverton-support-email-retries.yml');
  const ui = read('../app/support/page.tsx');
  assert.match(notifications, /eq\('recipient_id', user\.id\)/);
  assert.match(retry, /CRON_SECRET/);
  assert.match(retry, /attempts.*5/);
  assert.match(retry, /api\.web3forms\.com\/submit/);
  assert.match(workflow, /CRON_SECRET/);
  assert.match(ui, /Support updates/);
});

test('privileged profile rows cannot be accessed or mutated directly by browser roles', () => {
  const migration = read('../supabase/migrations/20261129185617_lock_down_profile_client_access.sql');
  assert.match(migration, /revoke all privileges on table public\.profiles from public, anon, authenticated/i);
});

test('support staff roles are owner-provisioned, audited, and server-verified', () => {
  const migration = read('../supabase/migrations/20261129184403_braverton_support_staff_attachments_refunds_integrations.sql');
  const auth = read('../lib/auth.ts');
  const staff = read('../app/api/admin/support/staff/route.ts');
  const supportApi = read('../app/api/admin/support/route.ts');
  assert.match(migration, /support_staff_role_events/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all .* from public, anon, authenticated/);
  assert.match(auth, /requireSupportStaff/);
  assert.match(auth, /ctx.profile.role !== 'support_admin'/);
  assert.match(staff, /requireOwner\(req\)/);
  assert.match(staff, /previous_role/);
  assert.match(staff, /new_role: nextRole/);
  assert.match(supportApi, /requireSupportStaff\(req\)/);
});

test('support attachments use a private bucket, signed uploads, content checks and ticket authorization', () => {
  const migration = read('../supabase/migrations/20261129184403_braverton_support_staff_attachments_refunds_integrations.sql');
  const route = read('../app/api/support/attachments/route.ts');
  const customerUi = read('../app/support/page.tsx');
  const staffUi = read('../app/admin/support/attachment-panel.tsx');
  assert.match(migration, /support-attachments','support-attachments',false,8388608/);
  assert.match(migration, /support_attachments/);
  assert.match(route, /createSignedUploadUrl/);
  assert.match(route, /sniffContentType/);
  assert.match(route, /ticketAccess/);
  assert.match(route, /application\/octet-stream/);
  assert.match(customerUi, /uploadToSignedUrl/);
  assert.match(staffUi, /uploadToSignedUrl/);
});

test('refunds are tracked as manual reviews and never trigger Paystack refunds', () => {
  const migration = read('../supabase/migrations/20261129184403_braverton_support_staff_attachments_refunds_integrations.sql');
  const history = read('../supabase/migrations/20261129184943_support_refund_review_history.sql');
  const tickets = read('../app/api/support/tickets/route.ts');
  const admin = read('../app/api/admin/support/route.ts');
  const panel = read('../app/admin/support/refund-review-panel.tsx');
  assert.match(migration, /support_refund_reviews/);
  assert.match(history, /support_refund_review_events/);
  assert.match(migration, /approved_for_manual_processing/);
  assert.match(tickets, /refundAmount/);
  assert.match(tickets, /customer_reason/);
  assert.match(admin, /support_refund_review_events/);
  assert.match(admin, /payment_action_taken: false/);
  assert.match(admin, /No payment or refund was initiated/);
  assert.match(panel, /manual follow-up only/);
  assert.doesNotMatch(admin, /paystack|refunds\.create|initialize.*payment/i);
});

test('engineer capabilities map to real executor paths and safe read-only probes', () => {
  const mapping = read('../lib/agents/integration-map.ts');
  const route = read('../app/api/admin/engineers/probe/route.ts');
  const ui = read('../app/admin/engineers/integration-probe-panel.tsx');
  const runtime = read('../lib/runtime/github-actions.ts');
  assert.match(mapping, /web_search:.*tavily/s);
  assert.match(mapping, /browser:.*github_actions_runtime/s);
  assert.match(mapping, /database_read:.*supabase/s);
  assert.match(route, /searchWeb/);
  assert.match(route, /generateText/);
  assert.match(route, /queueGitHubRuntimeJob/);
  assert.match(route, /Read-only probes/);
  assert.match(ui, /Run safe probes/);
  assert.match(runtime, /healthcheck/);
});

test('private runtime accepts only the new bounded browser healthcheck operation', () => {
  const migration = read('../supabase/migrations/20261129184644_enable_private_runtime_browser_healthchecks.sql');
  assert.match(migration, /'browser'/);
  const probe = read('../app/api/admin/engineers/probe/route.ts');
  assert.match(probe, /operation:'healthcheck'/);
  assert.match(probe, /runtime_job_id/);
});

test('admin entitlement controls support the Team plan and ignore future subscriptions', () => {
  const api = read('../app/api/admin/entitlements/route.ts');
  assert.match(api, /'team'/);
  assert.match(api, /starts_at\.is\.null,starts_at\.lte\./);
  assert.match(api, /current_period_start\.is\.null,current_period_start\.lte\./);
});
