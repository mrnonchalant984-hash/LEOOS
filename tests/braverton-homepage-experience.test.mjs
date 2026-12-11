import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('homepage provides accessible mobile navigation and a trust-by-design section', async () => {
  const landing = await read('components/BravertonLandingExperience.tsx');
  assert.match(landing, /aria-label={menuOpen \? "Close navigation" : "Open navigation"}/);
  assert.match(landing, /aria-expanded={menuOpen}/);
  assert.match(landing, /id="braverton-mobile-navigation"/);
  assert.match(landing, /id="trust"/);
  assert.match(landing, /Trust should be/);
  assert.match(landing, /formal commercial partnership/);
});

test('homepage uses its own marketing shell without a duplicate global header or footer', async () => {
  const chrome = await read('components/StoreChrome.tsx');
  assert.match(chrome, /if \(pathname === '\/'\)/);
  assert.match(chrome, /avoid rendering a second global header\/footer/);
});
