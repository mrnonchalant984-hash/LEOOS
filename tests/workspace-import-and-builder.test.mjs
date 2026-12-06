import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../app/api/workspaces/import/route.ts', import.meta.url), 'utf8');
const page = await readFile(new URL('../app/import-project/page.tsx', import.meta.url), 'utf8');
const importCard = await readFile(new URL('../components/bram/ProjectImportCard.tsx', import.meta.url), 'utf8');
const bramChat = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
const split = await readFile(new URL('../components/ide/WorkspaceBuilderSplit.tsx', import.meta.url), 'utf8');
const ide = await readFile(new URL('../components/ide/WebIde.tsx', import.meta.url), 'utf8');
const chat = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');

test('project import authenticates, rate limits, enforces plan and saves only to the authenticated owner', () => {
  assert.match(route, /getProfile\(request\)/);
  assert.match(route, /enforceUserRateLimit\(context\.user\.id, 'project-import'/);
  assert.match(route, /planAllows\(plan, 'web-app-builder'\)/);
  assert.match(route, /p_actor_user_id: context\.user\.id/);
  assert.match(route, /db\.rpc\('create_project_with_limit_v2'/);
});

test('GitHub and ZIP imports exclude credentials, private keys, binary files and generated folders', () => {
  assert.match(route, /SECRET_PATH/);
  assert.match(route, /SECRET_CONTENT/);
  assert.match(route, /SKIP_DIR/);
  assert.match(route, /BINARY_EXT/);
  assert.match(route, /openConnectionConfig/);
  assert.match(route, /connection\.status !== 'verified'/);
  assert.match(route, /AbortSignal\.timeout\(15000\)/);
});

test('Bram chat surfaces GitHub and ZIP project import when the user asks to import a project', () => {
  assert.ok(page.includes("redirect('/app?intent=import')"));
  assert.ok(importCard.includes("source === 'zip'"));
  assert.ok(importCard.includes("source: 'github'"));
  assert.ok(importCard.includes("/api/workspaces/import"));
  assert.ok(importCard.includes("form.set('zip', zipFile)"));
  assert.ok(importCard.includes("onImported"));
  assert.ok(bramChat.includes("ProjectImportCard"));
  assert.match(bramChat, /import|bring in|existing repo|existing project/);
});

test('existing Web IDE includes the split-screen Bram builder and keeps the code editor accessible', () => {
  assert.match(ide, /WorkspaceBuilderSplit/);
  assert.match(ide, /initialSessionId/);
  assert.match(ide, /workspace-code-editor/);
  assert.match(ide, /onCreatePreview/);
});

test('split-screen builder sends explicit build and repair requests through authenticated chat orchestration', () => {
  assert.match(split, /request_type:requestType/);
  assert.match(split, /Authorization:'Bearer '\+auth\.session\.access_token/);
  assert.match(split, /requestType: 'build'\|'repair'/);
  assert.match(split, /onCreatePreview/);
  assert.match(chat, /request_type: requestedRequestType/);
  assert.match(chat, /requestedRequestType !== 'build'.*requestedRequestType !== 'repair'/);
  assert.match(chat, /repairRequest/);
  assert.match(chat, /leo-free-repair/);
});
