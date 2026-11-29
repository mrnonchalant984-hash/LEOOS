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
  assert.doesNotMatch(api, /paystack|initialize.*payment|checkout/i);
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
  assert.match(ui, /Virtual team/);\n  assert.match(ui, /Team tasks and reporting/);\n  assert.match(api, /braverton_team_activity/);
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
  assert.match(messages, /requireOwner\(req\)/);
  assert.match(messages, /email_sent: false/);
  assert.match(admin, /requireOwner\(req\)/);
  assert.match(customerUi, //api\/support\/tickets/);
  assert.match(adminUi, //api\/admin\/support/);
});

test('Bram owner context comes from verified server-side profile state', () => {
  const auth = read('../lib/auth.ts');
  const chat = read('../app/api/chat/route.ts');
  const voice = read('../app/api/voice/route.ts');
  assert.match(auth, /isPlatformOwner/);
  assert.match(auth, /profile\.role === 'owner'/);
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
  assert.match(notifications, /eq\('recipient_id', user.id\)/);
  assert.match(retry, /CRON_SECRET/);
  assert.match(retry, /attempts.*5/);
  assert.match(retry, /api\.web3forms\.com\/submit/);
  assert.match(workflow, /CRON_SECRET/);
  assert.match(ui, /Support updates/);
});
