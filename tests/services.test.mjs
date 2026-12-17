import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('public services page explains customer benefits and routes actions to real product destinations', async () => {
  const page = await read('app/services/page.tsx');
  for (const route of ['/app', '/studio', '/app?intent=projects', '/integrations', '/pricing', '/templates']) {
    assert.ok(page.includes(`href: '${route}'`) || page.includes(`href="${route}"`), `missing service destination ${route}`);
  }
  assert.match(page, /Turn a good idea into something real/);
  assert.match(page, /Build with Bram/);
  assert.match(page, /Edit pages visually/);
  assert.match(page, /Start from a template/);
  assert.match(page, /Preview first\. Publish when you are ready/);
  assert.doesNotMatch(page, /FRAMEWORK_SUPPORT|Coming soon|Not available yet|API orchestration|runtime infrastructure/i);
});

test('public navigation and legacy portfolio URL direct visitors to services', async () => {
  const header = await read('components/Header.tsx');
  const footer = await read('components/Footer.tsx');
  const sidebar = await read('components/LEOAppShell.tsx');
  const config = await read('next.config.js');
  const sitemap = await read('app/sitemap.ts');
  assert.match(header, /\['Services',\s*'\/services'\]/);
  assert.match(footer, /href="\\/services">Hands-on services/);
  assert.match(sidebar, /\['Services','\/services',Sparkles\]/);
  assert.match(config, /source: '\/portfolio', destination: '\/services', permanent: true/);
  assert.match(sitemap, /path: '\/services'/);
  assert.doesNotMatch(sitemap, /path: '\/portfolio'/);
});

test('about page describes the service business rather than a personal portfolio', async () => {
  const about = await read('app/about/page.tsx');
  assert.match(about, /Braverton is an AI-assisted software workspace/);
  assert.match(about, /The platform is the main product/);
  assert.match(about, /Start building with Bram/);
  assert.doesNotMatch(about, /My portfolio|View portfolio|developer portfolio/i);
});
