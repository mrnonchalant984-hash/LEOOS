import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('public navigation dropdowns are controlled, exclusive and dismissible', async () => {
  const header = await read('components/Header.tsx');
  assert.ok(header.includes('useState<string | null>(null)'));
  assert.ok(header.includes('openMenu === group.label'));
  assert.ok(header.includes('onMouseLeave={() => setOpenMenu(null)}'));
  assert.ok(header.includes("addEventListener('pointerdown'"));
  assert.ok(header.includes("event.key === 'Escape'"));
  assert.ok(header.includes('setOpenMenu(null)'));
  assert.ok(!header.includes('<details') && !header.includes('<summary'));
  assert.ok(header.includes('bg-white p-2 text-gray-900 shadow-xl'));
  assert.ok(header.includes('hover:bg-gray-100'));
});

test('landing hero, specialist cards and template previews declare readable text colors', async () => {
  const landing = await read('components/BravertonLandingExperience.tsx');
  assert.ok(landing.includes('tracking-[-.075em] text-white'));
  assert.ok(landing.includes('text-slate-300 sm:text-base sm:leading-8'));
  assert.ok(landing.includes('text-lg font-semibold text-white">{name}'));
  assert.ok(landing.includes('text-slate-300">SPECIALIST'));
  assert.ok(landing.includes('text-xs leading-6 text-slate-300">{detail}'));
  assert.ok(landing.includes('text-[11px] leading-5 text-slate-300">{template.description}'));
  assert.ok(landing.includes('data-lx-preserve-contrast="true"'));
});

test('theme migration preserves explicit colors on marked dark and light surfaces', async () => {
  const [css, designSystem, header, landing, layout] = await Promise.all([
    read('app/globals.css'),
    read('app/design-system.css'),
    read('components/Header.tsx'),
    read('components/BravertonLandingExperience.tsx'),
    read('app/layout.tsx'),
  ]);
  assert.ok(css.includes('.public-nav .public-nav-dropdown a { color: #111827; }'));
  assert.ok(!css.includes('@media (prefers-color-scheme: dark)'));
  assert.ok(!css.includes('--foreground:'));
  assert.ok(designSystem.includes(':not([data-lx-preserve-contrast] *)'));
  assert.ok(designSystem.includes('mobile-public-nav .public-nav-dropdown a { color: #111827 !important; }'));
  assert.ok(header.includes('data-lx-preserve-contrast="true" className="public-nav-dropdown'));
  assert.ok(landing.includes('data-lx-preserve-contrast="true" className="overflow-hidden'));
  assert.ok(layout.includes("colorScheme: 'light dark'"));
});
