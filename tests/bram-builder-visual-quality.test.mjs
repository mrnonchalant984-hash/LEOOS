import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const prompt = await readFile(new URL('../lib/agents/website-builder.ts', import.meta.url), 'utf8');
const scaffold = await readFile(new URL('../lib/cloudflare-preview/static-assets.ts', import.meta.url), 'utf8');
const instantPreview = await readFile(new URL('../lib/ide/tsx-browser-preview.ts', import.meta.url), 'utf8');
const worker = await readFile(new URL('../scripts/cloudflare-preview-worker.mjs', import.meta.url), 'utf8');

test('Bram Builder requires premium visual craft and functional domain-specific product UI', () => {
  for (const requirement of [
    'VISUAL CRAFT STANDARD (BUILD-BLOCKING)',
    'rounded-2xl',
    'shadow-sm',
    'p-6/p-8',
    'lucide-react',
    'status',
    'Intl.NumberFormat',
    'multi-column footer',
    'browser-default blue links',
    'Never invent real customer metrics or testimonials',
  ]) assert.ok(prompt.includes(requirement), requirement);
});

test('generated Next.js scaffold has matching Tailwind v4 and v3 configuration paths', () => {
  assert.ok(scaffold.includes('@tailwindcss/postcss'));
  assert.ok(scaffold.includes('autoprefixer'));
  assert.ok(scaffold.includes('tailwind.config.ts'));
  assert.ok(scaffold.includes('@import "tailwindcss"'));
  assert.ok(scaffold.includes('@tailwind base;'));
  assert.ok(scaffold.includes('fonts.googleapis.com'));
  assert.ok(scaffold.includes("import './globals.css';"));
});

test('instant preview loads Tailwind CDN, Google Fonts and project CSS before app rendering', () => {
  assert.ok(instantPreview.includes('https://cdn.tailwindcss.com'));
  assert.ok(instantPreview.includes('fonts.googleapis.com/css2?family=Inter'));
  assert.ok(instantPreview.includes('Plus+Jakarta+Sans'));
  assert.ok(instantPreview.includes('braverton-preview-project-css'));
});

test('hosted preview blocks success when compiled CSS is missing, empty or incorrectly served', () => {
  assert.ok(worker.includes('OpenNext build emitted no CSS files'));
  assert.ok(worker.includes('OpenNext emitted an empty CSS asset'));
  assert.ok(worker.includes("contentType.includes('text/css')"));
  assert.ok(worker.includes('Cloudflare stylesheet was served empty'));
});
