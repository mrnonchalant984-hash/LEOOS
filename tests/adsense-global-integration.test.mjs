import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('AdSense loader is globally included once and ads.txt matches publisher', () => {
  const layout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  const adsTxt = readFileSync(new URL('../public/ads.txt', import.meta.url), 'utf8');
  assert.equal((layout.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(layout, /strategy="beforeInteractive"/);
  assert.match(adsTxt, /^google\.com, pub-8872751811502892, DIRECT, f08c47fec0942fa0\s*$/);
});

test('both AdSense units are rendered at separate positions on public routes', () => {
  const ads = readFileSync(new URL('../components/ads/AdSenseUnit.tsx', import.meta.url), 'utf8');
  const chrome = readFileSync(new URL('../components/StoreChrome.tsx', import.meta.url), 'utf8');
  assert.match(ads, /data-ad-client="ca-pub-8872751811502892"/);
  assert.match(ads, /data-full-width-responsive=\{format === 'auto' \? 'true' : undefined\}/);
  assert.match(chrome, /slot="8292996242" format="auto"/);
  assert.match(chrome, /slot="4834590828" format="autorelaxed"/);
  assert.match(chrome, /position="top"/);
  assert.match(chrome, /position="bottom"/);
  assert.match(chrome, /function shouldShowAds\(pathname: string\)/);
});

test('AdSense units are excluded from private account and checkout routes', () => {
  const chrome = readFileSync(new URL('../components/StoreChrome.tsx', import.meta.url), 'utf8');
  for (const route of ['/auth', '/app', '/admin', '/store/account', '/store/checkout']) {
    assert.ok(chrome.includes(`'${route}'`), `expected AdSense exclusion for ${route}`);
  }
});
