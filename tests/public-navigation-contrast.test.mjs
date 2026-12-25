import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('public navigation dropdowns are controlled, exclusive and dismissible', async () => {
  const header = await read('components/Header.tsx');
  assert.match(header, /useState<string \| null>\(null\)/);
  assert.match(header, /openMenu === group\.label/);
  assert.match(header, /onMouseLeave=\{\(\) => setOpenMenu\(null\)\}/);
  assert.match(header, /addEventListener\('pointerdown'/);
  assert.match(header, /event\.key === 'Escape'/);
  assert.match(header, /setOpenMenu\(null\)/);
  assert.doesNotMatch(header, /<details|<summary/);
  assert.match(header, /bg-white p-2 text-gray-900 shadow-xl/);
  assert.match(header, /hover:bg-gray-100/);
});

test('landing hero, specialist cards and template previews declare readable text colors', async () => {
  const landing = await read('components/BravertonLandingExperience.tsx');
  assert.match(landing, /tracking-\[-\.075em\] text-white/);
  assert.match(landing, /text-slate-300 sm:text-base sm:leading-8/);
  assert.match(landing, /text-lg font-semibold text-white">\{name\}/);
  assert.match(landing, /text-slate-300">SPECIALIST/);
  assert.match(landing, /text-xs leading-6 text-slate-300">\{detail\}/);
  assert.match(landing, /text-\[11px\] leading-5 text-slate-300">\{template\.description\}/);
});

test('dropdown link colors are isolated from legacy global navigation link styles', async () => {
  const css = await read('app/globals.css');
  assert.match(css, /\.public-nav \.public-nav-dropdown a \{ color: #111827; \}/);
  assert.match(css, /\.public-nav \.public-nav-dropdown a:hover \{ color: #111827; background-color: #f3f4f6; \}/);
  assert.doesNotMatch(css, /@media\s*\(prefers-color-scheme:\s*dark\)/i);
  assert.doesNotMatch(css, /--foreground\s*:/);
});
