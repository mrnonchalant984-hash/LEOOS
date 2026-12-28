import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('All project creation entry points use the same atomic quota RPC', async () => {
  const paths = [
    'app/api/workspaces/route.ts',
    'app/api/v2/projects/route.ts',
    'app/api/v1/projects/route.ts',
    'app/api/setup/projects/route.ts',
    'app/api/workspaces/import/route.ts',
    'app/api/builds/android/route.ts',
    'app/mcp/route.ts',
    'lib/ai/tool-orchestrator.ts',
  ];
  for (const path of paths) {
    const source = await read(path);
    assert.match(source, /create_project_with_limit_v2/, `${path} must use atomic project quota enforcement`);
    assert.doesNotMatch(source, /\.from\('projects'\)\.insert\(/, `${path} must not bypass the quota RPC with a direct insert`);
  }
});

test('Atomic project quota migration locks the owner or organization and validates file payload size', async () => {
  const migration = await read('supabase/migrations/20261130173000_project_quota_all_entrypoints.sql');
  assert.match(migration, /create_project_with_limit_v2/);
  assert.match(migration, /profiles where id = p_actor_user_id for update/);
  assert.match(migration, /organizations where id = p_organization_id for update/);
  assert.match(migration, /project_limit_reached/);
  assert.match(migration, /octet_length\(p_files::text\) > 25000000/);
  assert.match(migration, /grant execute .* to service_role/);
});

test('Successful build quotas use the current monthly billing window, not the calendar month', async () => {
  const route = await read('app/api/build-deploy/route.ts');
  const migration = await read('supabase/migrations/20261228170000_align_successful_build_quota_to_billing_cycle.sql');
  assert.match(route, /getPlanMonthlyUsageWindow\(plan\.subscription\)/);
  assert.match(route, /p_usage_window_start: buildUsageWindow\.startAt/);
  assert.match(route, /p_usage_window_end: buildUsageWindow\.endAt/);
  assert.match(migration, /created_at >= p_usage_window_start/);
  assert.match(migration, /created_at < p_usage_window_end/);
  assert.match(migration, /status in \('building', 'testing', 'deploying', 'live'\)/);
});
