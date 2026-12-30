import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInstantTsxPreview } from '../lib/ide/tsx-browser-preview.ts';

test('builds an isolated srcDoc for a saved React TSX project', () => {
  const result = buildInstantTsxPreview({
    'src/App.tsx': 'export default function App(){ return <main>Hello</main> }',
    'src/components/Nav.tsx': 'export function Nav(){ return <nav>Menu</nav> }',
    'src/styles.css': 'main { color: red }',
  });
  assert.equal(result.supported, true);
  if (!result.supported) return;
  assert.match(result.document, /esbuild-wasm@0\.25\.4/);
  assert.match(result.document, /braverton_preview_entry/);
  assert.match(result.document, /sandbox/); // sandbox is applied by the parent iframe
  assert.match(result.document, /default-src 'none'/);
  assert.match(result.document, /images\.unsplash\.com/);
});

test('rejects projects without a supported React entry point', () => {
  const result = buildInstantTsxPreview({ 'index.html': '<h1>Static</h1>' });
  assert.equal(result.supported, false);
});

test('rejects oversized source maps before embedding them in an iframe', () => {
  const result = buildInstantTsxPreview({ 'src/App.tsx': 'x'.repeat(500_001) });
  assert.equal(result.supported, false);
});
