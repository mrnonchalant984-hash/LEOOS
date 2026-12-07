import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('middleware forwards the rotated access token after refresh', async () => {
  const source = await readFile(new URL('../middleware.ts', import.meta.url), 'utf8');
  assert.match(source, /request\.cookies\.set\('leo_access_token', data\.session\.access_token\)/);
  assert.match(source, /request\.headers\.set\('authorization', 'Bearer ' \+ data\.session\.access_token\)/);
  assert.match(source, /NextResponse\.next\(\{ request \}\)/);
});
