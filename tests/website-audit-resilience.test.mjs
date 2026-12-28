import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Website Audit uses the 60-second dynamic route budget and bounded PageSpeed timeout', async () => {
  const route = await read('app/api/audit/route.ts');
  const pageSpeed = await read('lib/page-speed-insights.ts');
  assert.match(route, /export const maxDuration = 60/);
  assert.match(route, /export const dynamic = 'force-dynamic'/);
  assert.match(route, /Promise\.allSettled\(\[/);
  assert.match(route, /AUDIT_CACHE_TTL_MS = 12 \* 60 \* 1000/);
  assert.match(route, /normalizeAuditUrl/);
  assert.match(pageSpeed, /AbortSignal\.timeout\(55_000\)/);
});

test('Website Audit retains partial Lighthouse results and independent response-header checks', async () => {
  const route = await read('app/api/audit/route.ts');
  const page = await read('app/audit/page.tsx');
  assert.match(route, /mobileResult\.status === 'fulfilled'/);
  assert.match(route, /desktopResult\.status === 'fulfilled'/);
  assert.match(route, /failedStrategy\('mobile'/);
  assert.match(route, /failedStrategy\('desktop'/);
  assert.match(route, /headerResult\.status === 'fulfilled'/);
  assert.match(page, /Running Lighthouse audit \(takes ~15–30s\)/);
});
