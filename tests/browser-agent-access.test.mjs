import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync(new URL('../app/api/agents/computer-use/route.ts', import.meta.url), 'utf8');
const registry = readFileSync(new URL('../lib/agents/registry.ts', import.meta.url), 'utf8');
const runtime = readFileSync(new URL('../lib/runtime/github-actions.ts', import.meta.url), 'utf8');

test('browser and computer-use agents are available to non-owner authenticated accounts', () => {
  assert.match(registry, /\['browser','Browser Agent',[^\n]+,false,\['browser'\],\['read'\],false\]/);
  assert.match(registry, /\['computer-use','Computer Use Agent',[^\n]+,false,\['computer_use'\],\['read'\],false\]/);
  assert.doesNotMatch(route, /isPlatformOwner|owner-only/i);
  assert.match(route, /getProfile\(req\)/);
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
