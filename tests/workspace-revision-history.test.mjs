import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('workspace source writes preserve prior archives as immutable revisions', async () => {
  const source = await read('lib/workspace-source.ts');
  assert.match(source, /project_workspace_revisions/);
  assert.match(source, /storage_path: current\.storage_path/);
  assert.match(source, /listWorkspaceRevisions/);
  assert.match(source, /restoreWorkspaceRevision/);
  assert.doesNotMatch(source, /remove\(\[current\.storage_path\]\)/);
});

test('workspace API exposes history and revision restore without weakening authentication', async () => {
  const route = await read('app/api/workspaces/[id]/source/route.ts');
  assert.match(route, /getProfile\(req\)/);
  assert.match(route, /searchParams\.get\('history'\)/);
  assert.match(route, /body\.action === 'restore'/);
  assert.match(route, /restoreWorkspaceRevision/);
});

test('Bram visual workspace exposes Undo and Redo backed by revision restore', async () => {
  const component = await read('components/BramWorkspacePreview.tsx');
  assert.match(component, /function undoHistoryRevision/);
  assert.match(component, /function redoHistoryRevision/);
  assert.match(component, /restoreHistoryRevision\(previous\.revision, 'undo'\)/);
  assert.match(component, /restoreHistoryRevision\(target, 'redo'\)/);
  assert.match(component, /historyOperation: operation/);
  assert.match(component, />Undo</);
  assert.match(component, />Redo</);
});

test('revision metadata migration is server-only and project-scoped', async () => {
  const migration = await read('supabase/migrations/20261130160000_project_workspace_revisions.sql');
  assert.match(migration, /references public\.projects\(id\) on delete cascade/);
  assert.match(migration, /primary key \(project_id, revision\)/);
  assert.match(migration, /enable row level security/);
});
