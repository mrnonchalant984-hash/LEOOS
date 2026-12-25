import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('public navigation dropdowns are controlled, exclusive and dismissible', async () => {
  const header = await read('components/Header.tsx');
  assert.match(header, /useState<string \\| null>\\(null\\)/);
  assert.match(header, /openMenu === group\\.label/);
  assert.match(header, /onMouseLeave=\\{\\(\\) => setOpenMenu\\(null\\)\\}/);
  assert.match(header, /addEventListener\\('pointerdown'/);
  assert.match(header, /event\\.key === 'Escape'/);
  assert.match(header, /setOpenMenu\\(null\\)/);
  assert.doesNotMatch(header, /<details|<summary/);
  assert.match(header, /bg-white p-2 text-gray-900 shadow-xl/);
  assert.match(header, /hover:bg-gray-100/);
});

test('landing hero, specialist cards and template previews declare readable text colors', async () => {
  const landing = await read('components/BravertonLandingExperience.tsx');
  assert.match(landing, /tracking-\\[-\\.075em\\] text-white/);
  assert.match(landing, /text-slate-300 sm:text-base sm:leading-8/);
  assert.match(landing, /text-lg font-semibold text-white">\\{name\\}/);
  assert.match(landing, /text-slate-300">SPECIALIST/);
  assert.match(landing, /text-xs leading-6 text-slate-300">\\{detail\\}/);
  assert.match(landing, /text-\\[11px\\] leading-5 text-slate-300">\\{template\\.description\\}/);
  assert.match(landing, /data-lx-preserve-contrast="true"/);
});

test('theme migration preserves explicitly authored colors on marked dark and light surfaces', async () => {
  const [css, designSystem, header, landing, layout] = await Promise.all([
    read('app/globals.css'),
    read('app/design-system.css'),
    read('components/Header.tsx'),
    read('components/BravertonLandingExperience.tsx'),
    read('app/layout.tsx'),
  ]);
  assert.match(css, /\\.public-nav \\.public-nav-dropdown a \\{ color: #111827; \\}/);
  assert.doesNotMatch(css, /@media\\s*\\(prefers-color-scheme:\\s*dark\\)/i);
  assert.doesNotMatch(css, /--foreground\\s*:/);
  assert.match(designSystem, /:not\\(\\[data-lx-preserve-contrast\\] \\*\\)/);
  assert.match(designSystem, /mobile-public-nav \\.public-nav-dropdown a \\{ color: #111827 !important; \\}/);
  assert.match(header, /data-lx-preserve-contrast="true" className="public-nav-dropdown/);
  assert.match(landing, /data-lx-preserve-contrast="true" className="overflow-hidden/);
  assert.match(layout, /colorScheme: 'light dark'/);
});
