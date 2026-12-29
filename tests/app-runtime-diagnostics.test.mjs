import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appBoundary = readFileSync(new URL('../app/app/error.tsx', import.meta.url), 'utf8');
const globalBoundary = readFileSync(new URL('../app/global-error.tsx', import.meta.url), 'utf8');
const observabilityRoute = readFileSync(new URL('../app/api/observability/route.ts', import.meta.url), 'utf8');

test('app and global error boundaries expose copyable technical details', () => {
  for (const source of [appBoundary, globalBoundary]) {
    assert.match(source, /<details/);
    assert.match(source, /<summary[^>]*>Technical details<\/summary>/);
    assert.match(source, /error\.message/);
    assert.match(source, /error\.digest/);
    assert.match(source, /navigator\.clipboard/);
    assert.match(source, /console\.error/);
    assert.match(source, /fetch\('\/api\/observability'/);
    assert.doesNotMatch(source, /@sentry\/nextjs/);
  }
});

test('observability POST persists authenticated, redacted client runtime errors', () => {
  assert.match(observabilityRoute, /export async function POST/);
  assert.match(observabilityRoute, /getProfile\(req\)/);
  assert.match(observabilityRoute, /enforceUserRateLimit/);
  assert.match(observabilityRoute, /redactSensitiveText\(body\.message\)/);
  assert.match(observabilityRoute, /redactSensitiveText\(body\.stack\)/);
  assert.match(observabilityRoute, /from\('error_events'\)\.insert/);
  assert.match(observabilityRoute, /CLIENT_RUNTIME_ERROR/);
});
