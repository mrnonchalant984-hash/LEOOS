import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('generic OAuth start binds the state to the initiating browser', async () => {
  const source = await read('app/api/integrations/oauth/start/route.ts');
  assert.match(source, /response\.cookies\.set\('braverton_integration_oauth_state', state/);
  assert.match(source, /httpOnly: true/);
  assert.match(source, /sameSite: 'lax'/);
  assert.match(source, /path: '\/api\/integrations\/oauth'/);
});

test('generic OAuth callback checks browser state before consuming or redeeming it', async () => {
  const source = await read('app/api/integrations/oauth/callback/route.ts');
  const check = source.indexOf("request.cookies.get('braverton_integration_oauth_state')?.value !== state");
  const consume = source.indexOf(".update({ used_at: new Date().toISOString() })");
  const exchange = source.indexOf("https://github.com/login/oauth/access_token");
  assert.ok(check >= 0, 'callback must reject a state not held by this browser');
  assert.ok(consume > check, 'browser binding must be checked before state consumption');
  assert.ok(exchange > check, 'browser binding must be checked before token exchange');
  assert.match(source, /response\.cookies\.set\('braverton_integration_oauth_state', ''/);
});
