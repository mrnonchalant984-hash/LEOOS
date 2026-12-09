import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('Web IDE exposes finite real workspace execution jobs and polls owner-scoped status', async () => {
  const [ide, panel, submit, status] = await Promise.all([
    read('../components/ide/WebIde.tsx'),
    read('../components/ide/WorkspaceRuntimePanel.tsx'),
    read('../app/api/workspaces/[id]/runtime/route.ts'),
    read('../app/api/runtime/jobs/[id]/route.ts'),
  ]);
  assert.match(ide, /WorkspaceRuntimePanel/);
  for (const operation of ['inspect','install','test','typecheck','lint','build']) assert.ok(panel.includes(operation));
  assert.match(panel, /api\/workspaces\/\$\{encodeURIComponent\(workspaceId\)\}\/runtime/);
  assert.match(panel, /api\/runtime\/jobs/);
  assert.match(panel, /private runtime workflow/);
  assert.match(panel, /api\/agents\/computer-use/);
  assert.match(panel, /projectId: workspaceId/);
  assert.match(panel, /max 5 browser jobs\/hour/);
  assert.match(submit, /queueGitHubRuntimeJob/);
  assert.match(submit, /const allowed = new Set\(/);
  assert.match(status, /\.eq\('owner_id',auth\.user\.id\)/);
  assert.match(status, /\.select\('id,kind,operation,status,metadata,result,error,created_at,started_at,completed_at'\)/);
});
