import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../app/global-error.tsx', import.meta.url), 'utf8');

test('global error boundary uses the Next.js reset callback for recovery', () => {
  assert.match(source, /type GlobalErrorProps = \{[\s\S]*?reset: \(\) => void/);
  assert.match(source, /function GlobalError\(\{ error, reset \}: GlobalErrorProps\)/);
  assert.match(source, /onClick=\{reset\}/);
  assert.doesNotMatch(source, /retry/);
});

test('global error boundary reports the boundary and digest to Sentry', () => {
  assert.match(source, /Sentry\.captureException\(error,\s*\{/);
  assert.match(source, /boundary: 'global'/);
  assert.match(source, /route: 'app-shell'/);
  assert.match(source, /errorDigest: error\.digest/);
});
