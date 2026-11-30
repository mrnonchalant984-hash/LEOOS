import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('workspace GitHub sync requires an explicit confirmation and uses the customer GitHub App', async () => {
  const route = await read('app/api/workspaces/[id]/github/route.ts');
  assert.match(route, /getProfile\(req\)/);
  assert.match(route, /assertWorkspaceAccess\(auth\.user\.id, id, true\)/);
  assert.match(route, /body\.confirm !== true/);
  assert.match(route, /getGitHubAppInstallationTokenForId/);
  assert.match(route, /getGithubAuth\(auth\.user\.id\)/);
  assert.doesNotMatch(route, /getGithubAuth\(project\.user_id\)/);
  assert.match(route, /workspace-github-sync/);
});

test('workspace GitHub sync pushes to a feature branch and verifies the resulting ref', async () => {
  const route = await read('app/api/workspaces/[id]/github/route.ts');
  assert.match(route, /braverton-sync/);
  assert.match(route, /branch === defaultBranch/);
  assert.match(route, /verifiedRef\.object\?\.sha/);
  assert.match(route, /sync_branch: branch/);
  assert.match(route, /default_branch: defaultBranch/);
});

test('Bram exposes separate Push GitHub and Pull GitHub actions with confirmation', async () => {
  const component = await read('components/BramWorkspacePreview.tsx');
  assert.match(component, /Push GitHub/);
  assert.match(component, /Pull GitHub/);
  assert.match(component, /action: 'pull', confirm: true/);
  assert.match(component, /window\.confirm\('Pull the linked GitHub feature branch/);
  assert.match(component, /bram:workspace-saved/);
});

test('GitHub pull refuses to overwrite local edits and verifies the remote head stayed stable', async () => {
  const route = await read('app/api/workspaces/[id]/github-sync/route.ts');
  assert.match(route, /localManifest\.revision !== lastSyncedRevision/);
  assert.match(route, /localManifest\.revision\);/);
  assert.match(route, /finalSha !== startingSha/);
  assert.match(route, /syncError/);
  const source = await read('lib/workspace-source.ts');
  assert.match(source, /expectedRevision !== undefined/);
});

test('workspace GitHub sync excludes secrets and enforces bounded file uploads', async () => {
  const route = await read('app/api/workspaces/[id]/github/route.ts');
  assert.match(route, /safeSourcePath/);
  assert.match(route, /containsGithubSecret/);
  assert.match(route, /entries\.length > 150/);
  assert.match(route, /20 \* 1024 \* 1024/);
  const migration = await read('supabase/migrations/20261130162500_project_github_connections.sql');
  assert.match(migration, /references public\.projects\(id\) on delete cascade/);
  assert.match(migration, /enable row level security/);
});
