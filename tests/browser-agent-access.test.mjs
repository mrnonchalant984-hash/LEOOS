import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync(new URL('../app/api/agents/computer-use/route.ts', import.meta.url), 'utf8');
const registry = readFileSync(new URL('../lib/agents/registry.ts', import.meta.url), 'utf8');
const runtime = readFileSync(new URL('../lib/runtime/github-actions.ts', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const orchestrator = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');

test('browser and computer-use agents are available to non-owner authenticated accounts', () => {
  assert.match(registry, /\['browser','Browser Agent',[^\n]+,false,\['browser'\],\['read'\],false\]/);
  assert.match(registry, /\['computer-use','Computer Use Agent',[^\n]+,false,\['computer_use'\],\['read'\],false\]/);
  assert.doesNotMatch(route, /isPlatformOwner|owner-only/i);
  assert.match(route, /getProfile\(req\)/);
  assert.match(chat, /const browserWorkflow = Boolean\(ctx && !customAgent && isBrowserTaskIntent\(message, typeof project_id === 'string' && PROJECT_ID_RE.test\(project_id\)\)\)/);
  assert.match(orchestrator, /available to Bram for an explicit browser task requested by the signed-in user/);
  assert.doesNotMatch(orchestrator, /owner-authorized browser task|owner account/);
});

test('browser runtime remains authenticated, rate-limited and isolated per user', () => {
  assert.match(route, /if \(!ctx\) return NextResponse\.json\(\{ error: 'Sign in required\.'/);
  assert.match(route, /enforceUserRateLimit\(ctx\.user\.id, 'bram-computer-use'/);
  assert.match(route, /userId: ctx\.user\.id/);
  assert.match(route, /kind: 'browser'/);
  assert.match(runtime, /owner_id:input\.userId/);
});

test('browser task admission rejects private hosts and credential-bearing URLs', () => {
  assert.match(route, /url\.username \|\| url\.password/);
  assert.match(route, /url\.hostname === 'localhost'/);
  assert.match(route, /url\.hostname\.endsWith\('\.local'\)/);
  assert.match(route, /url\.hostname\.endsWith\('\.internal'\)/);
});


test('browser tests can target only an accessible project with a successful saved preview', () => {
  assert.match(route, /getProjectAccess\(ctx\.user\.id, ctx\.profile, projectId, 'read'\)/);
  assert.match(route, /from\('cloudflare_preview_jobs'\)/);
  assert.match(route, /\.eq\('project_id', workspaceId\)/);
  assert.match(route, /\.eq\('status', 'deployed'\)/);
  assert.match(route, /Create a successful project preview before running browser tests/);
  assert.match(route, /projectId \? \[url\.hostname\.toLowerCase\(\)\]/);
  assert.match(route, /project_id: workspaceId/);
  assert.match(orchestrator, /project_id: \{ type: "string" \}/);
  assert.match(orchestrator, /either a project_id for its saved preview or a public starting URL/);
  assert.match(orchestrator, /\{ task: inspectionTask, url, projectId, allowedDomains, assertions, viewport \}/);
  assert.match(route, /validateBrowserAssertions\(body\?\.assertions\)/);
  assert.match(route, /at most 20 browser assertions/);
  assert.match(route, /viewport/);
  assert.match(orchestrator, /selector_count_min/);
});
