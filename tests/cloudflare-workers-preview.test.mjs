import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  getOpenNextVersionForNext,
  getStaticRobotsTextFromLegacySource,
  getSupportedNextVersionForPreview,
  WORKER_WRANGLER_VERSION,
} from '../scripts/cloudflare-preview-versions.mjs';
import { readFile } from 'node:fs/promises';
import {
  getCloudflarePreviewWorkerName,
  isVerifiedCloudflareWorkerPreviewUrl,
  validateCloudflareWorkerPreviewFiles,
} from '../lib/cloudflare-preview/static-assets.ts';

const workerScript = await readFile(new URL('../scripts/cloudflare-preview-worker.mjs', import.meta.url), 'utf8');
const workerRoute = await readFile(new URL('../app/api/internal/previews/worker/route.ts', import.meta.url), 'utf8');
const resultRoute = await readFile(new URL('../app/api/internal/previews/result/route.ts', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261122172741_allow_cloudflare_worker_preview_error_codes.sql', import.meta.url), 'utf8');
const previewRoute = await readFile(new URL('../app/api/workspaces/[id]/preview/route.ts', import.meta.url), 'utf8');
const previewQuotaMigration = await readFile(new URL('../supabase/migrations/20261201090000_fix_preview_build_quota_separation.sql', import.meta.url), 'utf8');

test('Cloudflare Worker preview validator accepts static bundles and full Next.js source trees', () => {
  const staticResult = validateCloudflareWorkerPreviewFiles({
    'index.html': '<!doctype html><html><body>Preview</body></html>',
    'assets/site.css': 'body { font-family: sans-serif; }',
  });
  assert.equal(staticResult.ok, true);
  if (staticResult.ok) {
    assert.equal(staticResult.framework, 'static');
    assert.match(staticResult.files['index.html'], /<script src="\/braverton-preview-bridge\.js" defer><\/script>/);
    assert.match(staticResult.files['braverton-preview-bridge.js'], /braverton:preview-select/);
  }

  const nextResult = validateCloudflareWorkerPreviewFiles({
    'index.html': '<!doctype html><html><body>Static fallback</body></html>',
    'package.json': JSON.stringify({ dependencies: { next: '14.1.0', react: '18.2.0', 'react-dom': '18.2.0' } }),
    'app/layout.tsx': 'export default function RootLayout({ children }) { return <html><body>{children}</body></html>; }',
    'app/page.tsx': 'export default function Page() { return <main>Preview</main>; }',
    'tsconfig.json': '{}',
  });
  assert.equal(nextResult.ok, true);
  if (nextResult.ok) {
    assert.equal(nextResult.framework, 'nextjs');
    assert.match(nextResult.files['public/braverton-preview-bridge.js'], /braverton:preview-select/);
    assert.match(nextResult.files['app/layout.tsx'], /braverton-preview-bridge\.js/);
  }
});

test('partial Next.js source can still produce an instant static preview when root index.html is present', () => {
  const result = validateCloudflareWorkerPreviewFiles({
    'index.html': '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script src="https://cdn.tailwindcss.com"></script></head><body><main id="app">Working CBT v1</main><script>document.querySelector("#app").dataset.ready="true";</script></body></html>',
    'app/page.tsx': 'export default function IncompletePage() { return <main>Incomplete source</main>; }',
    'components/QuestionCard.tsx': 'export function QuestionCard() { return null; }',
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.framework, 'static');
    assert.match(result.files['index.html'], /Working CBT v1/);
    assert.match(result.files['braverton-preview-bridge.js'], /braverton:preview-select/);
  }
});

test('Cloudflare Worker preview validator rejects traversal, hidden files, secrets, and unsupported frameworks', () => {
  assert.equal(validateCloudflareWorkerPreviewFiles({ '../index.html': 'x' }).ok, false);
  assert.equal(validateCloudflareWorkerPreviewFiles({ '.env.local': 'x', 'index.html': 'x' }).ok, false);
  assert.equal(validateCloudflareWorkerPreviewFiles({ 'index.html': 'GEMINI_API_KEY=AIza' + 'A'.repeat(40) }).ok, false);
  assert.equal(validateCloudflareWorkerPreviewFiles({ 'package.json': '{}', 'src/main.rs': 'fn main() {}' }).ok, false);
});

test('Cloudflare Worker preview URLs are deterministic and restricted to the assigned worker', () => {
  const name = getCloudflarePreviewWorkerName('LeonardX', '7146ac84-aceb-4224-9ad9-0dfbb978ba74');
  assert.equal(name, 'leonardx-7146ac84aceb4224');
  assert.equal(isVerifiedCloudflareWorkerPreviewUrl('https://' + name + '.leonardudoh5.workers.dev/', name), true);
  assert.equal(isVerifiedCloudflareWorkerPreviewUrl('https://other.leonardudoh5.workers.dev/', name), false);
  assert.equal(isVerifiedCloudflareWorkerPreviewUrl('https://' + name + '.leonardx.pages.dev/', name), false);
});

test('Cloudflare preview runner is valid JavaScript and the API passes/verifies project-scoped Worker identity', () => {
  execFileSync(process.execPath, ['--check', 'scripts/cloudflare-preview-worker.mjs'], { stdio: 'pipe' });
  assert.match(workerRoute, /projectId:\s*job\.project_id/);
  assert.match(resultRoute, /getCloudflarePreviewWorkerName/);
  assert.match(resultRoute, /isVerifiedCloudflareWorkerPreviewUrl/);
  assert.match(previewRoute, /validateCloudflareWorkerPreviewFiles/);
  assert.match(workerScript, /opennextjs-cloudflare/);
  assert.match(workerScript, /workers\.dev/);
  assert.ok(workerScript.includes('wrangler.jsonc'));
  assert.ok(workerScript.includes('next.config.js'));
  assert.ok(workerScript.includes('Object.keys(job.files).some'));
  assert.ok(workerScript.includes("filePath.endsWith('.tsx')"));
  assert.ok(workerScript.includes('currentDevDependencies.typescript'));
  assert.ok(workerScript.includes('@types/react'));
  assert.ok(workerScript.includes('--include=dev'));
  assert.ok(workerScript.includes('preview health check'));
  assert.ok(workerScript.includes('captureWorkerRuntimeLogs'));
  assert.ok(workerScript.includes('diagnosticStatus >= 200'));
  assert.ok(workerScript.includes('return diagnosticStatus'));
  assert.ok(workerScript.includes('became healthy after warm-up'));
  assert.ok(workerScript.includes('cloudflareToken, accountId'));
  assert.ok(workerScript.includes("'tail', workerName"));
  assert.ok(workerScript.includes('timeout: 10_000'));
  assert.ok(!workerScript.includes("import { execFile, spawn }"));
  assert.ok(workerScript.includes("'tail', workerName"));
  assert.ok(workerScript.includes('attempt < 24'));
  assert.match(workerScript, /String\.fromCharCode\(10\)/);
  assert.ok(workerScript.indexOf("await writeWranglerConfig(directory, workerName, 'nextjs')") < workerScript.indexOf("['opennextjs-cloudflare', 'build']"));
  assert.match(migration, /preview_build_failed/);
  assert.match(migration, /preview_worker_configuration_failed/);
});

test('Cloudflare previews use independent preview caps and never consume production build quota', () => {
  assert.match(previewQuotaMigration, /create or replace function public\.create_cloudflare_preview_job/);
  assert.match(previewQuotaMigration, /preview_user_daily_limit/);
  assert.match(previewQuotaMigration, /preview_account_monthly_limit/);
  assert.doesNotMatch(previewQuotaMigration, /from public\.project_builds/);
  assert.match(previewQuotaMigration, /Preview jobs are not production builds/);
  assert.match(previewQuotaMigration, /grant execute .* to service_role/);
});

test('selects the current secure OpenNext adapter and upgrades legacy Next.js preview versions', () => {
  assert.equal(getSupportedNextVersionForPreview('14.2.5'), '15.5.29');
  assert.equal(getSupportedNextVersionForPreview('15.5.0'), '15.5.29');
  assert.equal(getSupportedNextVersionForPreview('16.3.8'), '16.4.5');
  assert.equal(getOpenNextVersionForNext('15.5.29'), '1.20.18');
  assert.equal(getOpenNextVersionForNext('16.4.5'), '1.20.18');
  assert.equal(WORKER_WRANGLER_VERSION, '4.164.0');
  assert.throws(() => getOpenNextVersionForNext('14.2.5'), /below the supported OpenNext security floor/);
  assert.throws(() => getSupportedNextVersionForPreview('17.0.0'), /No supported Cloudflare preview runtime/);
});


test('converts only static string-returning legacy robots metadata routes', () => {
  const source = [
    'export default function Robots() {',
    '  return \`User-agent: *',
    'Allow: /',
    'Sitemap: https://example.com/sitemap.xml\`;',
    '}',
  ].join('\n');
  assert.equal(
    getStaticRobotsTextFromLegacySource(source),
    'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n'
  );
  assert.equal(
    getStaticRobotsTextFromLegacySource('export default function robots() { return { rules: { userAgent: "*" } }; }'),
    null
  );
  const dynamicSource = [
    'export default function robots() {',
    '  return \`User-agent: ' + String.fromCharCode(36) + '{process.env.BOT}\\nAllow: /\`;',
    '}',
  ].join('\n');
  assert.equal(getStaticRobotsTextFromLegacySource(dynamicSource), null);
});
