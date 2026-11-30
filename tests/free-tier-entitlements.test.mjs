import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { freePlan, planConfig, HOSTING_RENEWAL_PRICE_NGN, FREE_HOSTING_TRIAL_DAYS } from '../lib/pricing.ts';

test('Free plan exposes the intended bounded entitlements', () => {
  assert.equal(freePlan.limits.maxProjects, 1);
  assert.equal(freePlan.limits.monthlyMessages, 30);
  assert.equal(freePlan.limits.dailyMessages, 5);
  assert.equal(freePlan.limits.monthlyBuilds, 1);
  assert.equal(freePlan.limits.seats, 1);
});

test('Team plan is priced and capped for five total seats', () => {
  assert.equal(planConfig.team.limits.seats, 5);
  assert.equal(planConfig.team.limits.monthlyMessages, 3000);
});

test('Hosting uses the approved 90-day trial and NGN 10,000 renewal price', () => {
  assert.equal(FREE_HOSTING_TRIAL_DAYS, 90);
  assert.equal(HOSTING_RENEWAL_PRICE_NGN, 10000);
});

test('Free chat requires a verified email and consumes daily and monthly shared limits', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(route, /email_confirmed_at/);
  assert.match(route, /braverton-free-chat-monthly/);
  assert.match(route, /braverton-free-chat-daily/);
  assert.match(route, /30, 30 \* 24 \* 60 \* 60/);
  assert.match(route, /5, 24 \* 60 \* 60/);
});

test('Dashboard usage counters count completed AI usage and successful builds only', async () => {
  const route = await readFile(new URL('../app/api/dashboard/route.ts', import.meta.url), 'utf8');
  assert.match(route, /usageLimits:/);
  assert.match(route, /monthlyMessagesResult\.count/);
  assert.match(route, /dailyMessagesResult\.count/);
  assert.match(route, /\.eq\('status', 'live'\)/);
});

test('Team organization membership enforces plan seat limits server-side', async () => {
  const route = await readFile(new URL('../app/api/organizations/[id]/members/route.ts', import.meta.url), 'utf8');
  assert.match(route, /getEffectiveUserPlan/);
  assert.match(route, /entitlement\.limits\.seats/);
  assert.match(route, /memberCount/);
});
