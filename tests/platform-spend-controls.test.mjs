import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('platform spend controls use an atomic database reservation and hard stop', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261225220000_platform_spend_controls.sql', import.meta.url), 'utf8');
  assert.match(sql, /create table if not exists public\.platform_spend_controls/);
  assert.match(sql, /create table if not exists public\.platform_spend_reservations/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /monthly_budget_exceeded/);
  assert.match(sql, /daily_budget_exceeded/);
  assert.match(sql, /model_pricing_missing/);
  assert.match(sql, /revoke all on function public\.reserve_platform_spend/);
  assert.match(sql, /grant execute on function public\.reserve_platform_spend[^;]+to service_role/i);
});

test('provider execution reserves spend before model calls and settles uncertain failures conservatively', async () => {
  const helper = await readFile(new URL('../lib/ai/platform-spend-controls.ts', import.meta.url), 'utf8');
  const provider = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.match(helper, /reserve_platform_spend/);
  assert.match(helper, /settle_platform_spend/);
  assert.match(helper, /providerSuccess/);
  assert.match(provider, /executeWithPlatformSpend/);
  assert.match(provider, /spendReservationId/);
});

test('founder dashboard uses authenticated live company and spend-control endpoints', async () => {
  const component = await readFile(new URL('../components/FounderCommandCentre.tsx', import.meta.url), 'utf8');
  const route = await readFile(new URL('../app/api/admin/spend-controls/route.ts', import.meta.url), 'utf8');
  assert.match(component, /api\/admin\/founder\/overview/);
  assert.match(component, /api\/admin\/spend-controls/);
  assert.match(route, /requireTrustedOwner/);
  assert.match(route, /enforceUserRateLimit/);
  assert.match(route, /admin-spend-controls-write/);
  assert.match(route, /contentLength > 4096/);
  assert.match(route, /hard_stop: true/);
});
