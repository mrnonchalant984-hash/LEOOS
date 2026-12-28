import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { freePlan, planConfig, HOSTING_RENEWAL_PRICE_NGN, FREE_HOSTING_TRIAL_DAYS, getPlanMonthlyUsageWindow } from '../lib/pricing.ts';

test('Free plan is capped at 100 monthly Bram AI messages and three projects', () => {
  assert.equal(freePlan.limits.maxProjects, 3);
  assert.equal(freePlan.limits.monthlyMessages, 100);
  assert.equal(freePlan.limits.dailyMessages, 0);
  assert.equal(freePlan.limits.monthlyBuilds, 3);
  assert.equal(freePlan.limits.seats, 1);
});

test('Team plan is priced and capped for five total seats', () => {
  assert.equal(planConfig.team.limits.seats, 5);
  assert.equal(planConfig.team.limits.monthlyBuilds, 50);
  assert.equal(planConfig.team.limits.monthlyMessages, 3_000);
  assert.equal(planConfig.standard.limits.maxProjects, 5);
  assert.equal(planConfig.standard.limits.monthlyMessages, 500);
  assert.equal(planConfig.pro.limits.maxProjects, 10);
  assert.equal(planConfig.pro.limits.monthlyMessages, 1_500);
  assert.equal(planConfig.unlimited.limits.maxProjects, 25);
  assert.equal(planConfig.unlimited.limits.monthlyMessages, 5_000);
  for (const key of ['pro', 'unlimited', 'team']) assert.ok(planConfig[key].features.includes('white-label-hosting'));
});

test('Pricing cards and comparison table display the configured Bram allowances', async () => {
  const page = await readFile(new URL('../app/pricing/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /freePlan\.limits\.monthlyMessages\.toLocaleString\(\)/);
  assert.match(page, /plan\.limits\.monthlyMessages\.toLocaleString\(\)/);
  assert.match(page, /Shared across 5 seats/);
  assert.match(page, /White-label hosting \(no Braverton badge\)/);
  assert.doesNotMatch(page, /Unlimited Bram AI usage/);
});

test('Hosting uses the approved 90-day trial and NGN 5,000 Standard renewal price', () => {
  assert.equal(FREE_HOSTING_TRIAL_DAYS, 90);
  assert.equal(HOSTING_RENEWAL_PRICE_NGN, 5000);
});

test('Free chat requires a verified email and enforces the monthly message allowance', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(route, /email_confirmed_at/);
  assert.match(route, /agentPlan\.limits\.monthlyMessages/);
  assert.match(route, /agentPlan\.teamOwnerUserId \|\| ctx\.user\.id/);
  assert.match(route, /enforceUserRateLimit\(ctx\.user\.id, `\$\{bucketPrefix\}-daily`/);
  assert.match(route, /getPlanMonthlyUsageWindow\(agentPlan\.subscription\)/);
  assert.match(route, /monthlyWindow\.ttlSeconds/);
  assert.match(route, /\$\{bucketPrefix\}-monthly/);
  assert.match(route, /\$\{bucketPrefix\}-daily/);
});

test('Free streaming chat shares verified-email checks and enforces the monthly message allowance', async () => {
  const route = await readFile(new URL('../app/api/chat/stream/route.ts', import.meta.url), 'utf8');
  assert.match(route, /getEffectiveUserPlan/);
  assert.match(route, /email_confirmed_at/);
  assert.match(route, /plan\.limits\.monthlyMessages/);
  assert.match(route, /plan\.teamOwnerUserId \|\| ctx\.user\.id/);
  assert.match(route, /enforceUserRateLimit\(ctx\.user\.id, `\$\{bucketPrefix\}-daily`/);
  assert.match(route, /\$\{bucketPrefix\}-monthly/);
  assert.match(route, /\$\{bucketPrefix\}-daily/);
});

test('Dashboard usage meters match enforced plan request buckets and successful builds', async () => {
  const route = await readFile(new URL('../app/api/dashboard/route.ts', import.meta.url), 'utf8');
  assert.match(route, /usageLimits:/);
  assert.match(route, /getPlanMonthlyUsageWindow\(entitlement\.subscription\)/);
  assert.match(route, /monthlyUsageWindow\.startAt/);
  assert.match(route, /monthlyUsageWindow\.endAt/);
  assert.match(route, /dailyMessages: \{ used: dailyMessagesResult\.data\?\.request_count \|\| 0, limit: entitlement\.key === 'free' \? 0/);
  assert.match(route, /messages: \{ used: monthlyMessagesResult\.data\?\.request_count \|\| 0, limit: entitlement\.limits\.monthlyMessages/);
  assert.match(route, /\.in\('status', \['building', 'testing', 'deploying', 'live'\]\)/);
});

test('Team organization membership enforces plan seat limits server-side', async () => {
  const route = await readFile(new URL('../app/api/organizations/[id]/members/route.ts', import.meta.url), 'utf8');
  assert.match(route, /getEffectiveUserPlan/);
  assert.match(route, /entitlement\.limits\.seats/);
  assert.match(route, /rpc\('add_team_organization_member'/);
  assert.match(route, /p_seat_limit: Math\.min\(entitlement\.limits\.seats, 5\)/);
  assert.match(route, /team_seat_limit_reached/);
  const planAccess = await readFile(new URL('../lib/plan-access.ts', import.meta.url), 'utf8');
  assert.match(planAccess, /const teamOwnerUserId = teamOwnerPlanIndex >= 0 \? ownerIds\[teamOwnerPlanIndex\] : undefined/);
  assert.match(planAccess, /teamOwnerUserId \}/);
  const migration = await readFile(new URL('../supabase/migrations/20261130170000_team_limits_atomic.sql', import.meta.url), 'utf8');
  assert.match(migration, /from public\.organizations where id = p_organization_id for update/);
  assert.match(migration, /current_seats \+ pending_seats >= p_seat_limit/);
});

test('Free chat routes keep email verification and apply the shared monthly quota', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const stream = await readFile(new URL('../app/api/chat/stream/route.ts', import.meta.url), 'utf8');
  assert.match(route, /agentPlan\.limits\.monthlyMessages/);
  assert.match(route, /agentPlan\.teamOwnerUserId \|\| ctx\.user\.id/);
  assert.match(stream, /plan\.limits\.monthlyMessages/);
  assert.match(stream, /plan\.teamOwnerUserId \|\| ctx\.user\.id/);
  assert.match(stream, /getPlanMonthlyUsageWindow\(plan\.subscription\)/);
  assert.match(stream, /monthlyWindow\.ttlSeconds/);
  assert.match(route, /email_confirmed_at/);
  assert.match(stream, /email_confirmed_at/);
});

test('Rolling 30-day chat quota is accepted by the database limiter', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261130110000_team_workspace_history_github.sql', import.meta.url), 'utf8');
  assert.match(migration, /p_window_seconds > 2678400/);
  assert.match(migration, /sync_branch text/);
});


test('Paid monthly Bram allowances reset on the subscription monthly anniversary', () => {
  const beforeRenewal = getPlanMonthlyUsageWindow({ current_period_start: '2026-11-15T12:00:00.000Z' }, new Date('2026-12-14T23:59:00.000Z'));
  const afterRenewal = getPlanMonthlyUsageWindow({ current_period_start: '2026-11-15T12:00:00.000Z' }, new Date('2026-12-15T12:00:00.000Z'));
  const freeWindow = getPlanMonthlyUsageWindow(null, new Date('2026-12-15T12:00:00.000Z'));
  assert.equal(beforeRenewal.key, '2026-11-15');
  assert.equal(afterRenewal.key, '2026-12-15');
  assert.equal(freeWindow.key, '2026-12-01');
  assert.ok(beforeRenewal.ttlSeconds > 0 && beforeRenewal.ttlSeconds < 86_400);
});

test('GitHub sync creates and verifies a feature branch instead of updating the default branch', async () => {
  const route = await readFile(new URL('../app/api/workspaces/[id]/github/route.ts', import.meta.url), 'utf8');
  assert.match(route, /refs\/heads\/\$\{branch\}/);
  assert.match(route, /verifiedRef\.object\?\.sha/);
  assert.match(route, /branch === defaultBranch/);
  assert.match(route, /containsGithubSecret/);
});

test('Workspace history uses compare-and-swap revision restore', async () => {
  const route = await readFile(new URL('../app/api/workspaces/[id]/history/route.ts', import.meta.url), 'utf8');
  const source = await readFile(new URL('../lib/workspace-source.ts', import.meta.url), 'utf8');
  assert.match(route, /expected_revision/);
  assert.match(source, /Number\(expectedRevision\) !== Number\(current\.revision/);
  assert.match(source, /project_workspace_revisions/);
});

test('Team Paystack subscription settlement recognizes the Team plan', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261130130000_team_paystack_subscription_support.sql', import.meta.url), 'utf8');
  assert.match(migration, /when 'team' then 30/);
  assert.match(migration, /apply_verified_subscription_payment/);
});

test('Team members see their inherited Team plan on the dashboard', async () => {
  const route = await readFile(new URL('../app/api/dashboard/route.ts', import.meta.url), 'utf8');
  const page = await readFile(new URL('../app/dashboard/page.tsx', import.meta.url), 'utf8');
  assert.match(route, /entitlement\.subscription \|\| accountSubscription/);
  assert.match(page, /Chat requests this month/);
  assert.match(page, /Chat requests today/);
});
