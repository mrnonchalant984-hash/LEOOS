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

test('public navigation exposes the Braverton company ecosystem and keeps legacy portfolio routing', async () => {
  const header = await read('components/Header.tsx');
  const footer = await read('components/Footer.tsx');
  const sidebar = await read('components/LEOAppShell.tsx');
  const config = await read('next.config.js');
  const sitemap = await read('app/sitemap.ts');
  assert.match(header, /Braverton Research.*\/research/);
  assert.match(header, /Braverton Community.*\/community/);
  assert.match(footer, /href="\/research"[^>]*>[\s\S]*?Braverton Research/);
  assert.match(footer, /href="\/community"[^>]*>[\s\S]*?Braverton Community/);
  assert.match(sidebar, /\['Services','\/services',Sparkles\]/);
  assert.match(config, /source: '\/portfolio', destination: '\/services', permanent: true/);
  assert.match(sitemap, /path: '\/services'/);
  assert.match(sitemap, /path: '\/research'/);
  assert.match(sitemap, /path: '\/community'/);
  assert.doesNotMatch(sitemap, /path: '\/portfolio'/);
});

test('about page positions Braverton as an independent AI software platform from Nigeria', async () => {
  const about = await read('app/about/page.tsx');
  assert.match(about, /Braverton is an independent AI software platform from Nigeria/);
  assert.match(about, /I’m Leonard Udoh, an independent software builder from Akwa Ibom, Nigeria/);
  assert.match(about, /Start building with Bram/);
  assert.doesNotMatch(about, /My portfolio|View portfolio|developer portfolio/i);
});
