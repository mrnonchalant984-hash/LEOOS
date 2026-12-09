import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('Web IDE exposes account-scoped full-project revision history and restore controls', async () => {
  const [ide, historyUi, route, source] = await Promise.all([
    read('../components/ide/WebIde.tsx'),
    read('../components/ide/WorkspaceRevisionHistory.tsx'),
    read('../app/api/workspaces/[id]/history/route.ts'),
    read('../lib/workspace-source.ts'),
  ]);
  assert.match(ide, /WorkspaceRevisionHistory/);
  assert.match(historyUi, /\/api\/workspaces\//);
  assert.match(historyUi, /expected_revision/);
  assert.match(historyUi, /window\.confirm/);
  assert.match(historyUi, /Restore a complete saved project snapshot/);
  assert.match(route, /export async function GET/);
  assert.match(route, /export async function POST/);
  assert.match(route, /getProjectAccess\(auth\.user\.id, auth\.profile, id, 'read'\)/);
  assert.match(route, /getProjectAccess\(auth\.user\.id, auth\.profile, id, 'write'\)/);
  assert.match(source, /export async function listWorkspaceRevisions/);
  assert.match(source, /export async function restoreWorkspaceRevision/);
  assert.match(source, /The workspace changed since history was loaded/);
});
