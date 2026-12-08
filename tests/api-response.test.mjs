import test from 'node:test';
import assert from 'node:assert/strict';
import { readApiResponse } from '../lib/api-response.ts';

function response(body, status = 200, contentType = 'application/json') {
  return new Response(body, { status, headers: { 'content-type': contentType, 'x-request-id': 'req-test-1' } });
}

test('parses a valid JSON API response and carries its request ID', async () => {
  const result = await readApiResponse(await response(JSON.stringify({ user: { id: 'u1' } })));
  assert.equal(result.ok, true);
  assert.equal(result.data.user.id, 'u1');
  assert.equal(result.requestId, 'req-test-1');
});

test('handles empty, malformed, and HTML responses without throwing', async () => {
  for (const item of [
    await response('', 502),
    await response('{"user":', 503),
    await response('<html>proxy error</html>', 502, 'text/html'),
  ]) {
    const result = await readApiResponse(item);
    assert.equal(result.ok, false);
    assert.equal(typeof result.error, 'string');
  }
});

test('preserves a meaningful backend JSON error on non-2xx responses', async () => {
  const result = await readApiResponse(await response(JSON.stringify({ error: 'Profile service unavailable' }), 503));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'Profile service unavailable');
});
