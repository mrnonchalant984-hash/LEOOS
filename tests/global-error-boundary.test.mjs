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

test('global error boundary logs and submits readable runtime diagnostics', () => {
  assert.match(source, /console\.error/);
  assert.match(source, /message: error\.message/);
  assert.match(source, /digest: error\.digest/);
  assert.match(source, /fetch\('\/api\/observability'/);
  assert.match(source, /<summary[^>]*>Technical details<\/summary>/);
  assert.doesNotMatch(source, /@sentry\/nextjs/);
});
