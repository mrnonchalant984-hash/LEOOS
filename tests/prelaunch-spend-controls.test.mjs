import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('pre-launch AI spend hard stops are disabled while priced usage remains ledgered', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20270101230000_disable_prelaunch_ai_spend_hard_stops.sql', import.meta.url), 'utf8');
  assert.match(sql, /set enabled = false[\s\S]*hard_stop = false/);
  assert.match(sql, /create or replace function public\.reserve_platform_spend/);
  assert.match(sql, /if v_policy\.enabled and v_policy\.per_request_budget_usd is not null/);
  assert.match(sql, /if v_policy\.enabled and v_policy\.monthly_budget_usd is not null/);
  assert.match(sql, /if v_policy\.enabled and v_policy\.daily_budget_usd is not null/);
  assert.match(sql, /insert into public\.platform_spend_reservations/);
  assert.match(sql, /model_pricing_missing/);
});
