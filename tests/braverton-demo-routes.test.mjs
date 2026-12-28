import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const demoIds = ['cutmaster', 'tastehub', 'john-doe', 'gracelife', 'primenest', 'techvault', 'azure-bay', 'medicalplus', 'noxva-export', 'explorenijia', 'leonard-collage', 'pixel-forge'];

test('all twelve homepage demo cards link to generated Braverton demo routes', async () => {
  const homepage = await read('components/BravertonSocialProof.tsx');
  const route = await read('app/demos/[slug]/page.tsx');
  const siteData = await read('data/site.ts');
  assert.ok(homepage.includes('href={`/demos/${project.id}`}'));
  assert.match(route, /generateStaticParams\(\)/);
  assert.match(route, /dynamicParams = false/);
  for (const id of demoIds) {
    assert.ok(siteData.includes('id:"' + id + '"'), 'missing homepage demo data for ' + id);
    assert.ok(route.includes("'" + id + "'") || route.includes(id + ':'), 'missing demo prompt or content for ' + id);
  }
});

test('every demo page has SEO metadata and the dismissible Braverton preview bar', async () => {
  const route = await read('app/demos/[slug]/page.tsx');
  const bar = await read('components/demos/DemoPreviewBar.tsx');
  const sitemap = await read('app/sitemap.ts');
  assert.match(route, /generateMetadata/);
  assert.match(route, /createPublicMetadata/);
  assert.match(route, /<DemoPreviewBar demoTitle=\{project\.name\} demoPrompt=\{prompt\} \/>/);
  assert.match(bar, /useState\(true\)/);
  assert.match(bar, /setVisible\(false\)/);
  assert.match(bar, /Live demo built with Braverton/);
  assert.match(bar, /Back to Braverton/);
  assert.match(bar, /Customize with Bram/);
  assert.match(bar, /encodeURIComponent\(demoPrompt\)/);
  assert.match(sitemap, /demos/);
});
