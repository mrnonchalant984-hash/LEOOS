import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { injectBravertonBadgeIntoDeployment } from '../lib/braverton-badge-injection.ts';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('badge injection creates a deployment-only runtime asset without mutating source files', () => {
  const source = [
    { path: 'app/layout.tsx', content: 'export default function Layout({ children }) { return <html><body>{children}</body></html>; }' },
    { path: 'app/page.tsx', content: 'export default function Page() { return <main>Customer site</main>; }' },
  ];
  const original = structuredClone(source);
  const result = injectBravertonBadgeIntoDeployment(source, {
    projectId: '123e4567-e89b-42d3-a456-426614174000',
    siteUrl: 'https://braverton.com.ng',
  });
  assert.deepEqual(source, original);
  assert.equal(result.length, 3);
  assert.match(result.find(file => file.path === 'app/layout.tsx').content, /__braverton\/badge-/);
  const script = result.find(file => file.path.startsWith('public/__braverton/badge-')).content;
  assert.match(script, /Built with Braverton/);
  assert.match(script, /https:\/\/braverton\.com\.ng\/\?ref=badge/);
  assert.match(script, /position: 'fixed'/);
  assert.match(script, /bottom: '1rem'/);
  assert.match(script, /right: '1rem'/);
});

test('badge injection is idempotent and refuses unsafe project identifiers or unsupported layouts', () => {
  const source = [{ path: 'app/layout.tsx', content: '<html><body>Page</body></html>' }];
  const options = { projectId: '123e4567-e89b-42d3-a456-426614174000', siteUrl: 'https://braverton.com.ng' };
  const once = injectBravertonBadgeIntoDeployment(source, options);
  const twice = injectBravertonBadgeIntoDeployment(once, options);
  assert.equal(twice.filter(file => file.path.startsWith('public/__braverton/badge-')).length, 1);
  assert.equal((twice[0].content.match(/__braverton\/badge-/g) || []).length, 1);
  assert.equal(injectBravertonBadgeIntoDeployment(source, { ...options, projectId: 'invalid' }), source);
  assert.equal(injectBravertonBadgeIntoDeployment([{ path: 'index.html', content: '<main>site</main>' }], options)[0].content, '<main>site</main>');
});

test('Vercel-only deployment transformation preserves clean GitHub and ZIP source paths', async () => {
  const route = await read('app/api/build-deploy/route.ts');
  const exporter = await read('lib/workspace-export.ts');
  const pricing = await read('lib/pricing.ts');
  assert.match(route, /const badgePlanEligible = plan\.key === 'free' \|\| plan\.key === 'standard'/);
  assert.match(route, /existingHosting\.status === 'trial' \|\| existingHosting\.status === 'active'/);
  assert.match(route, /const showBravertonBadge = badgePlanEligible && badgeHostingEligible/);
  assert.match(route, /injectBravertonBadgeIntoDeployment\(json\.files \|\| \[\]/);
  assert.match(route, /const files = deploymentSourceFiles\.map/);
  assert.match(route, /const blobs = await Promise\.all\(\(json\.files \|\| \[\]\)\.map/);
  assert.doesNotMatch(exporter, /braverton-badge|injectBravertonBadge/);
  assert.match(pricing, /HOSTING_RENEWAL_PRICE_NGN = 5_000/);
  for (const plan of ['pro:', 'unlimited:', 'team:']) {
    const start = pricing.indexOf(plan);
    assert.ok(start >= 0 && pricing.slice(start, start + 700).includes('white-label-hosting'));
  }
});
