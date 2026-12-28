import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const access = readFileSync(new URL('../lib/access.ts', import.meta.url), 'utf8');
const images = readFileSync(new URL('../lib/generation/images.ts', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../supabase/migrations/20261228190000_consume_user_credit_monthly_window.sql', import.meta.url), 'utf8');

test('feature credit RPC sends the exact six named arguments and consumes the structured result', () => {
  for (const name of ['p_user_id', 'p_feature', 'p_cost', 'p_free_monthly_allowance', 'p_usage_window_start', 'p_entitled']) {
    assert.match(access, new RegExp(name + ':'));
  }
  assert.match(access, /monthly_limit_reached/);
  assert.match(access, /Credit service is temporarily unavailable/);
});

test('image generation routes exhausted included monthly credits to the pricing upgrade prompt', () => {
  assert.match(images, /else if \(\(access\.monthlyAllowance \?\? 0\) > 0\)/);
  assert.match(images, /MONTHLY_LIMIT_REACHED/);
  assert.match(images, /\[View plans\]\(\/pricing\)/);
  assert.doesNotMatch(images, /if \(\/credit\|plan\|entitled\|subscription\//);
});

test('credit migration enforces a locked monthly allowance and reloads the PostgREST schema', () => {
  assert.match(migration, /p_user_id uuid[\s\S]*p_feature text[\s\S]*p_cost integer[\s\S]*p_free_monthly_allowance integer[\s\S]*p_usage_window_start timestamptz[\s\S]*p_entitled boolean/);
  assert.match(migration, /returns jsonb/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /credits_used/);
  assert.match(migration, /notify pgrst, 'reload schema'/i);
  assert.match(migration, /to authenticated, service_role/i);
});
