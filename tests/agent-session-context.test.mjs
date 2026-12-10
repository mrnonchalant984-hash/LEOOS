import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('manual agent runs validate chat-session ownership before persisting session context', () => {
  const route = fs.readFileSync('app/api/agents/run/route.ts', 'utf8');
  assert.match(route, /body\.session_id/);
  assert.match(route, /from\('chats_v2'\)[\s\S]{0,160}\.eq\('user_id', ctx\.user\.id\)/);
  assert.match(route, /session_id: sessionId/);
  assert.match(route, /sessionId: sessionId \|\| undefined/);
});

test('approved agent runs preserve the validated session ID into the tool registry', () => {
  const route = fs.readFileSync('app/api/agents/approve/route.ts', 'utf8');
  assert.match(route, /sessionId: typeof approval\.metadata\?\.session_id === 'string'/);
});

test('runAgent forwards session context and only enables workspace writes for explicit write requests', () => {
  const manager = fs.readFileSync('lib/agents/manager.ts', 'utf8');
  assert.match(manager, /sessionId\?: string/);
  assert.match(manager, /sessionId: meta\.sessionId/);
  assert.match(manager, /isExplicitWorkspaceWriteRequest\(task\)/);
  assert.match(manager, /sessionId: meta\.sessionId \}\)/);
});

test('manual workspace-write runs create an owner-scoped chat shell when no session is supplied', () => {
  const route = fs.readFileSync('app/api/agents/run/route.ts', 'utf8');
  assert.match(route, /randomUUID\(\)/);
  assert.match(route, /if \(!sessionId && needsWorkspaceWrite\)/);
  assert.match(route, /from\('chats_v2'\)\.insert/);
  assert.match(route, /Workspace-writing agent runs must use an interactive request/);
  assert.match(route, /session_id: sessionId/);
});
