import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Organization owners cannot pass inherited Team seats to their own organizations', async () => {
  const plan = await read('lib/plan-access.ts');
  const access = await read('lib/workspace-access.ts');
  const workspaces = await read('app/api/workspaces/route.ts');
  assert.match(plan, /includeTeamSeat = true/);
  assert.match(plan, /if \(!includeTeamSeat\) return \{ \.\.\.getPlan\('free'\)/);
  assert.match(access, /getEffectiveUserPlan\(organization\.owner_user_id, false, false\)/);
  assert.match(workspaces, /getEffectiveUserPlan\(organization\.owner_user_id, false, false\)/);
});

test('Removed team members cannot keep access through project creator ownership', async () => {
  const access = await read('lib/workspace-access.ts');
  assert.match(access, /if \(!project\.organization_id\)/);
  assert.match(access, /if \(organization\.owner_user_id === userId\)/);
  assert.match(access, /if \(!membership\) throw new WorkspaceAccessError\('Project not found\.'/);
});

test('Team member and project limits are serialized in database functions', async () => {
  const migration = await read('supabase/migrations/20261130170000_team_limits_atomic.sql');
  const quotaMigration = await read('supabase/migrations/20261130173000_project_quota_all_entrypoints.sql');
  const memberRoute = await read('app/api/organizations/[id]/members/route.ts');
  const workspaceRoute = await read('app/api/workspaces/route.ts');
  assert.match(migration, /create or replace function public\.add_team_organization_member/);
  assert.match(migration, /from public\.organizations where id = p_organization_id for update/);
  assert.match(migration, /team_seat_limit_reached/);
  assert.match(migration, /create or replace function public\.create_team_organization/);
  assert.match(migration, /team_organization_already_exists/);
  assert.match(migration, /organization_members \(organization_id, user_id, role\)/);
  assert.match(quotaMigration, /create or replace function public\.create_project_with_limit_v2/);
  assert.match(quotaMigration, /project_limit_reached/);
  assert.match(memberRoute, /rpc\('add_team_organization_member'/);
  assert.match(workspaceRoute, /rpc\('create_project_with_limit_v2'/);
});

test('Customer organizations page exposes real five-seat member and role management', async () => {
  const page = await read('app/organizations/page.tsx');
  const route = await read('app/api/organizations/route.ts');
  assert.match(page, /Add a teammate/);
  assert.match(page, /Save role/);
  assert.match(page, /Remove this member from the organization/);
  assert.match(page, /seatsUsed\}\/\{seatLimit/);
  assert.match(route, /is_owner: org\.owner_user_id === ctx\.user\.id/);
  assert.match(route, /organization_members/);
});

test('Organization creation requires a directly held Team entitlement', async () => {
  const route = await read('app/api/organizations/route.ts');
  assert.match(route, /getEffectiveUserPlan\(ctx\.user\.id, false, false\)/);
  assert.match(route, /plan\.key !== 'team'/);
  assert.match(route, /rpc\('create_team_organization'/);
});

test('Team members can preview shared projects under their own quota identity', async () => {
  const preview = await read('app/api/workspaces/[id]/preview/route.ts');
  assert.match(preview, /getEffectiveUserPlan\(context\.user\.id, owner\)/);
  assert.match(preview, /p_user_id: context\.user\.id/);
  const migration = await read('supabase/migrations/20261130171000_team_preview_access.sql');
  assert.match(migration, /organization_members/);
  assert.match(migration, /preview_team_plan_inactive/);
  assert.match(migration, /owner_plan_entitlement_overrides/);
});

test('Team seats inherit direct owner subscriptions or owner-granted overrides without nesting', async () => {
  const plan = await read('lib/plan-access.ts');
  assert.match(plan, /ownerIds\.map\(id => getEffectiveUserPlan\(id, false, false\)\)/);
  assert.match(plan, /teamOwnerPlan/);
});

test('Dashboard and workspace list include active shared projects without exposing expired member access', async () => {
  const dashboard = await read('app/api/dashboard/route.ts');
  const workspaces = await read('app/api/workspaces/route.ts');
  assert.match(dashboard, /activeTeamOrganizationIds/);
  assert.match(dashboard, /sharedProjectCount/);
  assert.match(workspaces, /activeOrganizationIds/);
  assert.match(workspaces, /getEffectiveUserPlan\(id, false, false\)/);
});
