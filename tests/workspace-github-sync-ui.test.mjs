import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('Web IDE exposes protected two-way GitHub connect, push and pull actions', async () => {
  const [ide, sync, route] = await Promise.all([
    read('../components/ide/WebIde.tsx'),
    read('../components/ide/WorkspaceGitHubSync.tsx'),
    read('../app/api/workspaces/[id]/github-sync/route.ts'),
  ]);
  assert.match(ide, /WorkspaceGitHubSync/);
  assert.match(sync, /action, confirm: true/);
  assert.match(sync, /Push changes/);
  assert.match(sync, /Pull changes/);
  assert.match(sync, /window\.confirm/);
  assert.match(route, /\['connect','push','pull'\]/);
  assert.match(route, /if \(body\.action === 'connect'\)/);
  assert.match(route, /if \(body\.action === 'pull'\)/);
  assert.match(route, /Braverton will not push directly to main or master/);
  assert.match(route, /local workspace has edits that have not been pushed/);
  assert.match(route, /GitHub accepted the push but read-back verification did not match/);
});
