import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

test('AdSense is removed from the global shell and storefront chrome', () => {
  const layout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  const chrome = readFileSync(new URL('../components/StoreChrome.tsx', import.meta.url), 'utf8');
  const forbidden = /pagead2\\.googlesyndication\\.com|adsbygoogle|ca-pub-8872751811502892|AdSenseUnit/i;
  assert.doesNotMatch(layout, forbidden);
  assert.doesNotMatch(chrome, forbidden);
  assert.equal(existsSync(new URL('../public/ads.txt', import.meta.url)), false);
  assert.equal(existsSync(new URL('../components/ads/AdSenseUnit.tsx', import.meta.url)), false);
});
