import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  getOpenNextVersionForNext,
  getSupportedNextVersionForPreview,
  OPENNEXT_CLOUDFLARE_VERSION,
  WORKER_WRANGLER_VERSION,
} from '../scripts/cloudflare-preview-versions.mjs';
import {
  MAX_CLOUDFLARE_PREVIEW_FILE_BYTES,
  MAX_CLOUDFLARE_PREVIEW_FILES,
  MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES,
  isCloudflarePagesProjectName,
  isVerifiedCloudflarePreviewUrl,
  validateStaticPreviewFiles,
  validateCloudflareWorkerPreviewFiles,
} from '../lib/cloudflare-preview/static-assets.ts';

const source = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Cloudflare preview attempts use preview caps and never consume production monthly build quota', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261130171000_team_preview_access.sql', import.meta.url), 'utf8');
  assert.match(migration, /preview_user_daily_limit/);
  assert.match(migration, /preview_account_monthly_limit/);
  assert.match(migration, /Preview jobs are not production builds/);
  assert.doesNotMatch(migration, /user_build_count|preview_user_monthly_limit|from public\.project_builds/);
});

test('Cloudflare Worker preview prefers a valid Next.js app over a stale root index.html', () => {
  const result = validateCloudflareWorkerPreviewFiles({
    'index.html': '<main>Old static export</main>',
    'package.json': JSON.stringify({ dependencies: { next: '15.5.7', react: '19.1.0' }, scripts: { build: 'next build' } }),
    'app/page.tsx': 'export default function Page() { return <main>Current app</main>; }',
    'app/layout.tsx': 'export default function Layout({ children }) { return <html><body>{children}</body></html>; }',
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.framework, 'nextjs');

  const staticResult = validateCloudflareWorkerPreviewFiles({
    'index.html': '<main>Static site</main>',
  });
  assert.equal(staticResult.ok, true);
  if (staticResult.ok) assert.equal(staticResult.framework, 'static');
});

test('static preview accepts bounded prebuilt HTML assets only', () => {
  const result = validateStaticPreviewFiles({
    'index.html': '<main>Ready</main>',
    'assets/app.js': 'document.body.dataset.ready = "true";',
    'assets/site.css': 'body { color: black; }',
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.files['index.html'], '<main>Ready</main>');
    assert.equal(result.totalBytes, new TextEncoder().encode('<main>Ready</main>document.body.dataset.ready = "true";body { color: black; }').byteLength);
  }
});

test('static preview rejects missing entry point, source files, traversal, and hidden files', () => {
  assert.deepEqual(validateStaticPreviewFiles({ 'site.css': 'body{}' }), { ok: false, code: 'missing_index' });
  assert.deepEqual(validateStaticPreviewFiles({ 'index.html': 'ok', 'app.tsx': 'export default 1' }), { ok: false, code: 'unsupported_file' });
  assert.deepEqual(validateStaticPreviewFiles({ 'index.html': 'ok', '../secret.js': 'bad' }), { ok: false, code: 'invalid_files' });
  assert.deepEqual(validateStaticPreviewFiles({ 'index.html': 'ok', '.env': 'secret' }), { ok: false, code: 'invalid_files' });
  assert.deepEqual(validateStaticPreviewFiles({ 'index.html': 'ok', 'INDEX.HTML': 'duplicate' }), { ok: false, code: 'invalid_files' });
  assert.deepEqual(validateStaticPreviewFiles({ 'index.html': 'ok', 'assets/app.js': 'const token = "ghp_abcdefghijklmnopqrstuvwxyz1234567890";' }), { ok: false, code: 'sensitive_credential' });
});

test('static preview enforces existing workspace file and tighter deployment caps', () => {
  const oversized = 'x'.repeat(MAX_CLOUDFLARE_PREVIEW_FILE_BYTES + 1);
  assert.deepEqual(validateStaticPreviewFiles({ 'index.html': oversized }), { ok: false, code: 'file_too_large' });

  const files = { 'index.html': 'x' };
  for (let index = 0; index < MAX_CLOUDFLARE_PREVIEW_FILES; index++) files[`assets/${index}.js`] = '';
  assert.deepEqual(validateStaticPreviewFiles(files), { ok: false, code: 'too_many_files' });

  const overTotal = { 'index.html': 'x' };
  for (let index = 0; index < 8; index++) overTotal[`assets/${index}.css`] = 'x'.repeat(250_000);
  assert.deepEqual(validateStaticPreviewFiles(overTotal), { ok: false, code: 'file_too_large' });
});

test('Cloudflare project names and preview URLs are tightly constrained', () => {
  assert.equal(isCloudflarePagesProjectName('leo-preview'), true);
  assert.equal(isCloudflarePagesProjectName('-unsafe'), false);
  assert.equal(isCloudflarePagesProjectName('UpperCase'), false);
  assert.equal(isVerifiedCloudflarePreviewUrl('https://leo-preview-abc.leo-preview.pages.dev/', 'leo-preview-abc', 'leo-preview'), true);
  assert.equal(isVerifiedCloudflarePreviewUrl('https://attacker.example/', 'leo-preview-abc', 'leo-preview'), false);
  assert.equal(isVerifiedCloudflarePreviewUrl('https://leo-preview-abc.leo-preview.pages.dev.attacker.example/', 'leo-preview-abc', 'leo-preview'), false);
  assert.equal(isVerifiedCloudflarePreviewUrl('http://leo-preview-abc.leo-preview.pages.dev/', 'leo-preview-abc', 'leo-preview'), false);
});

test('preview API is owner- and plan-scoped and the deployment queue has hard caps', async () => {
  const route = await source('app/api/workspaces/[id]/preview/route.ts');
  const migration = await source('supabase/migrations/20261105120000_cloudflare_static_previews.sql');
  const workflow = await source('.github/workflows/cloudflare-preview-worker.yml');
  assert.match(route, /getProfile\(req\)/);
  assert.match(route, /getEffectiveUserPlan/);
  assert.match(route, /validateCloudflareWorkerPreviewFiles/);
  assert.match(route, /create_cloudflare_preview_job/);
  assert.match(route, /status: 202/);
  assert.match(migration, /where user_id = p_user_id and created_at >= now\(\) - interval '24 hours'/i);
  assert.match(migration, /preview_user_monthly_limit/);
  assert.match(migration, /status in \('building','testing','deploying','live'\)/i);
  assert.match(migration, /where created_at >= now\(\) - interval '30 days'/i);
  assert.match(migration, /create unique index if not exists cloudflare_preview_jobs_one_active_per_project/i);
  assert.match(migration, /for update skip locked/i);
  assert.match(migration, /enable row level security/i);
  assert.match(workflow, /CLOUDFLARE_API_TOKEN/);
  assert.match(workflow, /CLOUDFLARE_PAGES_PROJECT/);
  assert.doesNotMatch(workflow, /wrangler pages project create/);
});

test('preview worker stores no credentials in job payloads and verifies project-scoped Worker deployment', async () => {
  const worker = await source('scripts/cloudflare-preview-worker.mjs');
  const resultRoute = await source('app/api/internal/previews/result/route.ts');
  assert.equal(WORKER_WRANGLER_VERSION, '4.164.0');
  assert.match(worker, /wrangler@' \+ WORKER_WRANGLER_VERSION/);
  assert.match(worker, /wrangler\.jsonc/);
  assert.match(worker, /workers\.dev/);
  assert.match(worker, /SECRET_PATTERNS/);
  assert.match(worker, /redirect: 'manual'/);
  assert.match(worker, /api\/internal\/previews\/result/);
  assert.match(resultRoute, /isVerifiedCloudflareWorkerPreviewUrl/);
  assert.match(resultRoute, /static_files: \{\}/);
  assert.doesNotMatch(resultRoute, /CLOUDFLARE_API_TOKEN/);
});

test('preview worker upgrades legacy Next.js projects to the current OpenNext security floor', () => {
  assert.equal(OPENNEXT_CLOUDFLARE_VERSION, '1.20.18');
  assert.equal(getSupportedNextVersionForPreview('14.2.5'), '15.5.29');
  assert.equal(getSupportedNextVersionForPreview('15.5.9'), '15.5.29');
  assert.equal(getSupportedNextVersionForPreview('15.5.29'), '15.5.29');
  assert.equal(getSupportedNextVersionForPreview('16.3.6'), '16.4.5');
  assert.equal(getSupportedNextVersionForPreview('16.4.5'), '16.4.5');
  assert.equal(getOpenNextVersionForNext('15.5.29'), '1.20.18');
  assert.equal(getOpenNextVersionForNext('16.4.5'), '1.20.18');
  assert.throws(() => getSupportedNextVersionForPreview('17.0.0'), /No supported Cloudflare preview runtime/);
  assert.throws(() => getOpenNextVersionForNext('14.2.5'), /below the supported OpenNext security floor/);
});

test('scheduled preview worker fails visibly when credentials are missing', async () => {
  const workflow = await source('.github/workflows/cloudflare-preview-worker.yml');
  assert.match(workflow, /cron: '\*\/5 \* \* \* \*'/);
  assert.match(workflow, /push:\n    branches:\n      - main/);
  assert.match(workflow, /Required Cloudflare preview worker secrets are missing/);
  assert.doesNotMatch(workflow, /ready=false/);
  assert.match(workflow, /timeout-minutes: 30/);
});

test('preview queue supports bounded retries, lease recovery, and persistent heartbeats', async () => {
  const migration = await source('supabase/migrations/20261123124237_cloudflare_preview_retries_and_heartbeats.sql');
  const workerRoute = await source('app/api/internal/previews/worker/route.ts');
  const resultRoute = await source('app/api/internal/previews/result/route.ts');
  const worker = await source('scripts/cloudflare-preview-worker.mjs');
  assert.match(migration, /attempts between 0 and 3/);
  assert.match(migration, /lease_expires_at <= now\(\)/);
  assert.match(migration, /cloudflare_preview_worker_heartbeats/);
  assert.match(workerRoute, /p_lease_seconds: 1800/);
  assert.match(workerRoute, /cloudflare_preview_worker_heartbeats/);
  assert.match(workerRoute, /lease_expires_at: new Date\(Date.now\(\) \+ 30 \* 60 \* 1000\)/);
  assert.match(resultRoute, /const shouldRetry = status === 'failed' && \(job\.attempts \|\| 0\) < 3/);
  assert.match(resultRoute, /nextStatus === 'queued'/);
  assert.match(worker, /setInterval\(\(\) =>/);
  assert.match(worker, /errorMessage/);
});

test('Cloudflare preview worker accepts the exact database-generated branch and reports claimed-job validation failures', async () => {
  const worker = await source('scripts/cloudflare-preview-worker.mjs');
  const migration = await source('supabase/migrations/20261201090000_fix_preview_build_quota_separation.sql');
  assert.match(migration, /'braverton-preview-' \|\| replace\(p_project_id::text, '-', ''\)/);
  assert.match(worker, /const expectedBranchName = 'braverton-preview-' \+ projectId\.replaceAll\('-', ''\)\.toLowerCase\(\)/);
  assert.doesNotMatch(worker, /leo-preview-/);
  assert.match(worker, /function validateClaimIdentity\(value\)/);
  assert.match(worker, /const claim = validateClaimIdentity\(payload\.job\)/);
  assert.match(worker, /job = validateJob\(payload\.job, expectedPrefix\)/);
  assert.match(worker, /result = \{ id: claim\.id, workerId: claim\.workerId, status, errorCode: code, errorMessage \}/);
  assert.match(worker, /await requestJson\(new URL\('\/api\/internal\/previews\/result', baseUrl\), secret, result\)/);
});
