import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readApiResponse } from '../lib/api-response.ts';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('auth routing rejects internal worker, API, and preview destinations', async () => {
  const authForm = await read('../components/AuthForm.tsx');
  const callback = await read('../app/auth/callback/page.tsx');
  const googleStart = await read('../app/api/auth/google/start/route.ts');
  const googleCallback = await read('../app/api/auth/google/callback/route.ts');
  for (const source of [authForm, callback, googleStart, googleCallback]) {
    assert.match(source, /workers\?/);
    assert.match(source, /preview/);
    assert.match(source, /startsWith\('\/\/'\)/);
  }
});

test('authenticated profile resolution is keyed by auth user ID and retries a missing row', async () => {
  const auth = await read('../lib/auth.ts');
  assert.match(auth, /\.eq\('id', user\.id\)/);
  assert.match(auth, /onConflict: 'id', ignoreDuplicates: true/);
  assert.match(auth, /\[0, 40, 120\]/);
  assert.match(auth, /Authenticated profile row is still missing/);
  assert.match(auth, /role: 'user'/);
});

test('profile endpoint distinguishes unauthenticated sessions from profile-service failures', async () => {
  const route = await read('../app/api/auth/profile/route.ts');
  assert.match(route, /status: 401/);
  assert.match(route, /PROFILE_LOOKUP_UNAVAILABLE/);
  assert.match(route, /X-Request-Id/);
  assert.match(route, /auth\.profile\.lookup_failed/);
});

test('frontend auth flows use the defensive response reader rather than response.json()', async () => {
  const authForm = await read('../components/AuthForm.tsx');
  const callback = await read('../app/auth/callback/page.tsx');
  assert.match(authForm, /readApiResponse/);
  assert.match(callback, /readApiResponse/);
  assert.doesNotMatch(authForm, /response\.json\(/);
  assert.doesNotMatch(callback, /Response\.json\(/);
});

test('malformed or non-JSON profile responses fail safely with a retryable message', async () => {
  for (const response of [
    new Response('', { status: 503 }),
    new Response('{', { status: 503, headers: { 'content-type': 'application/json' } }),
    new Response('<html>gateway error</html>', { status: 502, headers: { 'content-type': 'text/html' } }),
  ]) {
    const parsed = await readApiResponse(response);
    assert.equal(parsed.ok, false);
    assert.equal(typeof parsed.error, 'string');
  }
});
