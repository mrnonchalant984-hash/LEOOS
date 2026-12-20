import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('legacy website project IDs resolve to the owned canonical source project', async () => {
  const access = await read('lib/workspace-access.ts');
  const projectAccess = await read('lib/project-access.ts');
  assert.match(access, /from\('website_projects'\)/);
  assert.match(access, /select\('source_project_id'\)/);
  assert.match(access, /eq\('id', projectId\)/);
  assert.match(access, /eq\('id', sourceProjectId\)/);
  assert.match(access, /organization_members/);
  assert.match(projectAccess, /website_projects/);
  assert.match(projectAccess, /source_project_id/);
});

test('workspace source operations use the canonical project ID for archive and revision records', async () => {
  const source = await read('lib/workspace-source.ts');
  assert.match(source, /ensureRecord\(project\.user_id, project\.id\)/);
  assert.match(source, /persistArchive\(project\.user_id, project\.id/);
  assert.match(source, /return \{ projectId: project\.id/);
  assert.match(source, /replaceWorkspaceTextFiles/);
  assert.match(source, /if \(TEXT_EXT\.test\(path\)\) \{/);
  assert.match(source, /Saved file verification failed/);
});

test('workspace routes use canonical IDs for preview, GitHub, export and browser history', async () => {
  const files = await read('app/api/workspaces/[id]/files/route.ts');
  const preview = await read('app/api/workspaces/[id]/preview/route.ts');
  const livePreview = await read('app/api/workspaces/[id]/live-preview/route.ts');
  const github = await read('app/api/workspaces/[id]/github/route.ts');
  const githubSync = await read('app/api/workspaces/[id]/github-sync/route.ts');
  const exportRoute = await read('app/api/workspaces/[id]/export/route.ts');
  const history = await read('app/api/runtime/jobs/route.ts');
  for (const route of [files, preview, livePreview, github, githubSync, exportRoute]) {
    assert.match(route, /access\.id|workspaceId = project\.id/);
  }
  assert.match(preview, /p_project_id: workspaceId/);
  assert.match(livePreview, /workerHeaders\(config, 'POST', workspaceId/);
  assert.match(githubSync, /getWorkspaceManifest\(access\.user_id, workspaceId\)/);
  assert.match(exportRoute, /downloadWorkspaceArchive\(auth\.user\.id, workspaceId\)/);
  const bramWorkspace = await read('app/api/bram/workspace/route.ts');
  const browserJobs = await read('app/api/agents/computer-use/route.ts');
  const dataToken = await read('app/api/workspaces/[id]/preview/data-token/route.ts');
  const share = await read('app/api/workspaces/[id]/preview/share/route.ts');
  const comments = await read('app/api/workspaces/[id]/preview/comments/route.ts');
  const expo = await read('app/api/builds/expo/route.ts');
  const godot = await read('app/api/builds/godot/route.ts');
  const godotAssets = await read('app/api/builds/godot/assets/route.ts');
  const workerEvents = await read('app/api/bram/executions/worker-events/route.ts');
  assert.match(history, /projectId = access\.id/);
  assert.match(bramWorkspace, /website_projects/);
  assert.match(browserJobs, /workspaceId = access\.id/);
  assert.match(dataToken, /workspaceId = access\.id/);
  assert.match(share, /workspaceId = access\.id/);
  assert.match(comments, /requestedWorkspaceId!==share\.project_id/);
  assert.match(expo, /workspaceId = access\.id/);
  assert.match(godot, /workspaceId = access\.id/);
  assert.match(godotAssets, /website_projects/);
  assert.match(workerEvents, /workspaceId=access\.id/);
});

test('IDE saves are revision-checked and persist to the source archive', async () => {
  const route = await read('app/api/workspaces/[id]/files/route.ts');
  const editor = await read('components/ide/WebIde.tsx');
  const gameStudio = await read('components/games/BrowserGameStudio.tsx');
  assert.match(route, /replaceWorkspaceTextFiles/);
  assert.match(route, /expected_revision/);
  assert.match(editor, /source_revision/);
  assert.match(editor, /expected_revision: sourceRevision/);
  assert.match(gameStudio, /expected_revision\\s*:\\s*sourceRevision/);
});
