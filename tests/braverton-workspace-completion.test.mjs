import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('device timezone is distinct from optional GPS coordinates', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /Device time zone:/);
  assert.match(widget, /Device time and time zone do not require GPS/);
  assert.match(widget, /Include location when browser permission is granted/);
  assert.match(widget, /localContextEnabled && localLocation \? \{ location: localLocation \} : \{\}/);
  assert.match(widget, /locationPermissionStatus === [\"']denied[\"']/);
});

test('npm approves only the pinned install scripts required by the production and Cloudflare builds', async () => {
  const packageJson = JSON.parse(await read('package.json'));
  assert.equal(packageJson.allowScripts['esbuild@0.25.4'], true);
  assert.equal(packageJson.allowScripts['esbuild@0.28.2'], true);
  assert.equal(packageJson.allowScripts['unrs-resolver@1.12.2'], true);
  assert.equal(packageJson.allowScripts['workerd@1.20261109.1'], true);
  assert.equal(packageJson.allowScripts['dtrace-provider@0.8.8'], undefined);
  assert.equal(packageJson.allowScripts['@google/genai@2.29.1'], undefined);
});

test('Core readiness does not fail solely because optional background workers are disabled', async () => {
  const route = await read('app/api/health/ready/route.ts');
  assert.match(route, /requiredConfiguration/);
  assert.match(route, /Object\.values\(requiredConfiguration\)\.every\(Boolean\)/);
  assert.match(route, /capabilities:/);
  assert.doesNotMatch(route, /Object\.values\(env\)\.every\(Boolean\)/);
});

test('Project runtime jobs retain their project association and expose owner-scoped status', async () => {
  const runner = await read('lib/project-runner.ts');
  assert.match(runner, /projectId: input\.projectId/);
  const route = await read('app/mcp/route.ts');
  assert.match(route, /runProjectRunnerOperation\(\{ ownerId: userId, projectId, files: project\.files, operation \}\)/);
  assert.match(route, /\.eq\('owner_id', userId\)/);
  assert.match(route, /\.eq\('kind', 'workspace'\)/);
  assert.match(route, /mcp_project_runner/);
  assert.match(route, /getProjectOperationStatus/);
  const server = await read('lib/mcp/server.ts');
  assert.match(server, /registerTool\('get_project_operation_status'/);
  assert.match(server, /readOnlyHint: true/);
});

test('Team workspace access is centralized and role/plan checked', async () => {
  const access = await read('lib/workspace-access.ts');
  assert.match(access, /ownerPlan\.key !== 'team'/);
  assert.match(access, /role === 'ADMIN' \|\| role === 'DEVELOPER'/);
  const projects = await read('app/api/workspaces/route.ts');
  assert.match(projects, /organization_id/);
  assert.match(projects, /active Team plan/);
  const members = await read('app/api/organizations/[id]/members/route.ts');
  assert.match(members, /entitlement\.key !== 'team'/);
  assert.match(members, /entitlement\.limits\.seats/);
});

test('Shared workspace file and export APIs require read or write access', async () => {
  const files = await read('app/api/workspaces/[id]/files/route.ts');
  assert.match(files, /getProjectAccess\(context\.user\.id, context\.profile, id, 'read'\)/);
  assert.match(files, /getProjectAccess\(context\.user\.id, context\.profile, id, 'write'\)/);
  const exportRoute = await read('app/api/workspaces/[id]/export/route.ts');
  assert.match(exportRoute, /getProjectAccess\(auth\.user\.id, auth\.profile, id, 'read'\)/);
});

test('GitHub sync supports feature-branch push, pull, secret filtering, conflict detection and read-back verification', async () => {
  const route = await read('app/api/workspaces/[id]/github-sync/route.ts');
  assert.match(route, /body\.action === 'pull'/);
  assert.match(route, /body\.action === 'connect'/);
  assert.match(route, /!\['connect','push','pull'\]\.includes\(body\.action\)/);
  assert.match(route, /isSensitiveGithubPath/);
  assert.match(route, /containsGithubSecret/);
  assert.match(route, /last_commit_sha/);
  assert.match(route, /branch has advanced since the last sync/);
  assert.match(route, /force: false/);
  assert.match(route, /verify\.object\?\.sha/);
  const migration = await read('supabase/migrations/20261130162500_project_github_connections.sql');
  assert.match(migration, /add column if not exists sync_branch/);
});

test('Uploaded source archive feeds the real preview and records safe element selection', async () => {
  const preview = await read('app/api/workspaces/[id]/preview/route.ts');
  assert.match(preview, /downloadWorkspaceArchive/);
  assert.match(preview, /resolvePreviewSource/);
  assert.match(preview, /candidateRoot/);
  assert.match(preview, /projectEntries/);
  const assets = await read('lib/cloudflare-preview/static-assets.ts');
  assert.match(assets, /PREVIEW_BRIDGE_SCRIPT/);
  assert.match(assets, /braverton:preview-select/);
  assert.match(assets, /braverton-preview-bridge\.js/);
  assert.match(assets, /injectNextPreviewBridge/);
});

test('Bram visual selection edits real archive files with revision checks', async () => {
  const component = await read('components/BramWorkspacePreview.tsx');
  assert.match(component, /event\.source !== iframeRef\.current\?\.contentWindow/);
  assert.match(component, /Apply text via Bram/);
  assert.match(component, /action: 'push'/);
  assert.match(component, /Save colour to source/);
  assert.match(component, /Save spacing to source/);
  assert.match(component, /Save font to source/);
  assert.match(component, /saveVisualStyle/);
  assert.match(component, /braverton:preview-style/);
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /selected_element: previewElementForRequest/);
  assert.match(widget, /!selectedPreviewElement/);
  const chat = await read('app/api/chat/route.ts');
  assert.match(chat, /USER-SELECTED PREVIEW ELEMENT/);
  assert.match(chat, /allowWorkspaceWrites:/);
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(tools, /name: 'write_workspace_source_file'/);
  assert.match(tools, /writeWorkspaceTextFile\(userId, sourceId, args\.path, args\.content, args\.expected_revision\)/);
  assert.match(tools, /restorable_revision_created: true/);
});
