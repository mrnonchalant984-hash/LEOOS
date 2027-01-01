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
import { createInstantReactPreviewFiles } from '../lib/cloudflare-preview/react-preview.ts';
import {
  getCloudflarePreviewWorkerName,
  isVerifiedCloudflareWorkerPreviewUrl,
  validateCloudflareWorkerPreviewFiles,
  ensureNextJsPreviewScaffold,
} from '../lib/cloudflare-preview/static-assets.ts';

const workerScript = await readFile(new URL('../scripts/cloudflare-preview-worker.mjs', import.meta.url), 'utf8');
const workerRoute = await readFile(new URL('../app/api/internal/previews/worker/route.ts', import.meta.url), 'utf8');
const resultRoute = await readFile(new URL('../app/api/internal/previews/result/route.ts', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261122172741_allow_cloudflare_worker_preview_error_codes.sql', import.meta.url), 'utf8');
const previewRoute = await readFile(new URL('../app/api/workspaces/[id]/preview/route.ts', import.meta.url), 'utf8');
const reactPreview = await readFile(new URL('../lib/cloudflare-preview/react-preview.ts', import.meta.url), 'utf8');
const previewQuotaMigration = await readFile(new URL('../supabase/migrations/20261201090000_fix_preview_build_quota_separation.sql', import.meta.url), 'utf8');
const tsxPreviewSource = await readFile(new URL('../lib/ide/tsx-browser-preview.ts', import.meta.url), 'utf8');
const wranglerConfig = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const openNextConfig = await readFile(new URL('../open-next.config.ts', import.meta.url), 'utf8');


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

test('Next.js projects use OpenNext and the instant compiler has bounded App Router support', () => {
  assert.ok(previewRoute.includes('const hasNextAppRouter ='));
  assert.ok(previewRoute.includes('const hasNextConfig ='));
  assert.ok(previewRoute.includes('|| hasNextAppRouter || hasNextConfig'));
  assert.match(previewRoute, /const instantReactFiles = isNextJsProject \? null/);
  assert.ok(tsxPreviewSource.includes('next/link'));
  assert.ok(tsxPreviewSource.includes('next/navigation'));
  assert.ok(tsxPreviewSource.includes('next/image'));
  assert.ok(tsxPreviewSource.includes('next/font/google'));
  assert.ok(tsxPreviewSource.includes('4000'));
  assert.ok(tsxPreviewSource.includes('unhandledrejection'));
  assert.ok(tsxPreviewSource.includes('braverton:navigate'));
  assert.ok(workerScript.includes("path.join(directory, '.open-next', 'assets', '_next', 'static')"));
  assert.ok(workerScript.includes('verifyNextStaticAssets(url)'));
  assert.ok(workerScript.includes('OpenNext build emitted no CSS files'));
  assert.ok(workerScript.includes('OpenNext emitted an empty CSS asset'));
  assert.ok(workerScript.includes("contentType.includes('text/css')"));
  assert.ok(workerScript.includes('Cloudflare stylesheet was served empty'));
  assert.ok(workerScript.includes("framework === 'nextjs'"));
  assert.equal(wranglerConfig.main, '.open-next/worker.js');
  assert.equal(wranglerConfig.assets.directory, '.open-next/assets');
  assert.equal(wranglerConfig.assets.binding, 'ASSETS');
  assert.match(openNextConfig, /defineCloudflareConfig\(\{\}\)/);
});

test('Next.js App Router projects cannot fall back to the generic Braverton Preview HTML shell', () => {
  assert.ok(previewRoute.includes('const hasNextAppRouter ='));
  assert.ok(previewRoute.includes('const hasNextConfig ='));
  assert.ok(previewRoute.includes('|| hasNextAppRouter || hasNextConfig'));
  assert.match(previewRoute, /const instantReactFiles = isNextJsProject \? null : createInstantReactPreviewFiles/);
  assert.ok(previewRoute.includes('hasNextAppRouter'));
  assert.match(reactPreview, /<title>Braverton Preview<\/title>/);
  assert.match(tsxPreviewSource, /const layoutPath = \['app\/layout\.tsx'/);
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
test('page-only Next.js output is scaffolded into a complete Cloudflare preview bundle', () => {
  const scaffold = ensureNextJsPreviewScaffold({
    'app/page.tsx': 'export default function Page() { return <main>Ready</main>; }',
  });
  assert.deepEqual(Object.keys(scaffold.addedFiles).sort(), ['app/globals.css', 'app/layout.tsx', 'next.config.mjs', 'package.json', 'postcss.config.mjs', 'tailwind.config.ts', 'tsconfig.json']);
  const manifest = JSON.parse(scaffold.files['package.json']);
  for (const dependency of ['next', 'react', 'react-dom', 'lucide-react', 'framer-motion', 'tailwindcss']) {
    assert.equal(typeof manifest.dependencies[dependency], 'string', dependency + ' must be installed');
  }
  const validation = validateCloudflareWorkerPreviewFiles(scaffold.files);
  assert.equal(validation.ok, true);
  if (validation.ok) assert.equal(validation.framework, 'nextjs');
  assert.match(scaffold.files['app/layout.tsx'], /globals\.css/);
  assert.match(scaffold.files['app/globals.css'], /@import ["']tailwindcss["']/);
  assert.match(scaffold.files['app/globals.css'], /@config/);
  assert.ok(scaffold.files['postcss.config.mjs'].includes("tailwindcss: { config: './tailwind.config.ts' }"));
  assert.match(scaffold.files['tailwind.config.ts'], /content:/);
  assert.match(scaffold.files['app/layout.tsx'], /<html lang="en">/);
});

test('Next.js scaffold preserves existing user layout and package dependencies', () => {
  const layout = 'export default function Layout({ children }) { return <html><body>{children}</body></html>; }';
  const scaffold = ensureNextJsPreviewScaffold({
    'app/page.tsx': 'export default function Page() { return <main />; }',
    'app/layout.tsx': layout,
    'package.json': JSON.stringify({ name: 'custom-app', dependencies: { next: '15.2.0', react: '19.0.0', custom: '1.0.0' } }),
  });
  const manifest = JSON.parse(scaffold.files['package.json']);
  assert.equal(manifest.name, 'custom-app');
  assert.equal(manifest.dependencies.next, '15.2.0');
  assert.equal(manifest.dependencies.custom, '1.0.0');
  assert.ok(scaffold.files['app/layout.tsx'].includes(layout));
  assert.ok(scaffold.files['app/layout.tsx'].includes("import './globals.css';"));
  assert.equal(scaffold.addedFiles['app/layout.tsx'], scaffold.files['app/layout.tsx']);
  assert.equal(typeof manifest.dependencies['lucide-react'], 'string');
});


test('page-only React and Next.js source gets a preview-only browser entry without changing workspace source', () => {
  const source = {
    'package.json': JSON.stringify({ dependencies: { next: '16.3.6', react: '19.1.0', 'react-dom': '19.1.0', 'lucide-react': '^0.468.0', 'framer-motion': '^11.18.2' } }),
    'app/page.tsx': "'use client';\\nimport Link from 'next/link';\\nimport Hero from '@/components/Hero';\\nexport default function Page() { return <main><Hero /><Link href='/about'>About</Link></main>; }",
    'components/Hero.tsx': "export default function Hero() { return <h1 className='text-3xl'>Hello Braverton</h1>; }",
    'app/globals.css': 'body { margin: 0; }',
  };
  const originalPage = source['app/page.tsx'];
  const preview = createInstantReactPreviewFiles(source);
  assert.ok(preview);
  assert.match(preview['index.html'], /cdn\.tailwindcss\.com/);
  assert.match(preview['index.html'], /type="importmap"/);
  assert.match(preview['index.html'], /react-dom\/client/);
  assert.match(preview['index.html'], /lucide-react/);
  assert.match(preview['index.html'], /framer-motion/);
  assert.match(preview['index.html'], /@babel\/standalone@7\.28\.5/);
  assert.match(preview['index.html'], /next\/link/);
  assert.match(preview['index.html'], /braverton-preview-sources/);
  assert.equal(preview['app/globals.css'], source['app/globals.css']);
  assert.deepEqual(JSON.parse(preview['braverton-preview-runtime.json']), {
    framework: 'react', version: 1, entry: 'app/page.tsx',
  });
  assert.equal(source['app/page.tsx'], originalPage);
  assert.equal(source['app/layout.tsx'], undefined);
});

test('instant React preview declines server-only, async, CSS-module, and existing static-entry projects', () => {
  assert.equal(createInstantReactPreviewFiles({
    'app/page.tsx': "import { headers } from 'next/headers'; export default function Page(){return <main/>}",
  }), null);
  assert.equal(createInstantReactPreviewFiles({
    'app/page.tsx': 'export default async function Page(){return <main/>}',
  }), null);
  assert.equal(createInstantReactPreviewFiles({
    'app/page.tsx': "import styles from './page.module.css'; export default function Page(){return <main className={styles.root}/>}",
    'app/page.module.css': '.root { color: red }',
  }), null);
  assert.equal(createInstantReactPreviewFiles({
    'index.html': '<!doctype html><div>Existing static preview</div>',
    'App.tsx': 'export default function App(){return <main/>}',
  }), null);
});

test('Next.js Cloudflare builds require emitted ASSETS-bound chunks and verify their live HTTP responses', () => {
  assert.match(workerScript, /\.open-next', 'assets', '_next', 'static'/);
  assert.match(workerScript, /wrangler\.assets\?\.directory !== '\.open-next\/assets'/);
  assert.match(workerScript, /wrangler\.assets\?\.binding !== 'ASSETS'/);
  assert.match(workerScript, /async function verifyNextStaticAssets/);
  assert.ok(workerScript.includes('JavaScript chunks'));
  assert.match(workerScript, /returned HTTP/);
  assert.match(workerScript, /HTTP 200/);
});

test('Cloudflare preview worker deploys the generated React entry as static assets without OpenNext', () => {
  assert.match(workerScript, /previewRuntime\?\.framework === 'react'/);
  assert.match(workerScript, /delete staticFiles\['braverton-preview-runtime\.json'\]/);
  assert.match(previewRoute, /recoverHtmlPreviewEntry\(previewSource\) \|\| previewSource/);
  assert.match(previewRoute, /createInstantReactPreviewFiles\(compatiblePreviewSource\)/);
  assert.match(previewRoute, /!instantReactFiles && Object\.keys\(scaffold\.addedFiles\)\.length/);
});


test('instant preview recognizes the alternate Next.js and React page entry locations', () => {
  for (const entry of ['src/app/page.tsx', 'page.tsx', 'App.tsx']) {
    const preview = createInstantReactPreviewFiles({
      [entry]: 'export default function Page(){return <main>Ready</main>}',
    });
    assert.ok(preview, entry);
    assert.equal(JSON.parse(preview['braverton-preview-runtime.json']).entry, entry);
  }
  assert.match(previewRoute, /candidateRoot}\/\$\{file\}/);
});


test('instant preview falls back when browser code references server environment or async components', () => {
  assert.equal(createInstantReactPreviewFiles({
    'app/page.tsx': 'export default function Page(){return <main>{process.env.SECRET}</main>}',
  }), null);
  assert.equal(createInstantReactPreviewFiles({
    'app/page.tsx': 'async function Page(){return <main/>} export default Page;',
  }), null);
});


test('Next.js scaffold chooses matching Tailwind v3 PostCSS and CSS directives', () => {
  const scaffold = ensureNextJsPreviewScaffold({
    'app/page.tsx': 'export default function Page() { return <main className="p-8">Ready</main>; }',
    'package.json': JSON.stringify({ devDependencies: { tailwindcss: '^3.4.17' } }),
  });
  const manifest = JSON.parse(scaffold.files['package.json']);
  assert.equal(manifest.devDependencies.tailwindcss, '^3.4.17');
  assert.equal(manifest.devDependencies.autoprefixer, '^10.4.21');
  assert.ok(scaffold.files['postcss.config.mjs'].includes("tailwindcss: { config: './tailwind.config.ts' }"));
  assert.match(scaffold.files['app/globals.css'], /@tailwind base;/);
  assert.match(scaffold.files['app/globals.css'], /@tailwind components;/);
  assert.match(scaffold.files['app/globals.css'], /@tailwind utilities;/);
  assert.ok(scaffold.files['app/globals.css'].indexOf('fonts.googleapis.com') < scaffold.files['app/globals.css'].indexOf('@tailwind base;'));
  assert.doesNotMatch(scaffold.files['app/globals.css'], /@import ["']tailwindcss["']/);
});
