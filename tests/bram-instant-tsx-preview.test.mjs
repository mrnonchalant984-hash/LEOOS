import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildInstantTsxPreview } from '../lib/ide/tsx-browser-preview.ts';
test('instant TSX preview emits a sandbox document for saved multi-file React source', () => {
  const result = buildInstantTsxPreview({
    'package.json': JSON.stringify({ dependencies: { react: '19.1.0', 'react-dom': '19.1.0', 'lucide-react': '^0.468.0' } }),
    'src/App.tsx': "import { Navbar } from './components/Navbar'; import './app.css'; export default function App(){ return <Navbar/> }",
    'src/components/Navbar.tsx': "export function Navbar(){ return <nav>Velvet Crumb</nav> }",
    'src/app.css': 'nav { color: brown; }',
  });
  assert.equal(result.supported, true);
  assert.ok(result.document.includes('esbuild-wasm'));
  assert.ok(result.document.includes('src/components/Navbar.tsx'));
  assert.ok(result.document.includes('Content-Security-Policy'));
  assert.ok(result.document.includes('cdn.tailwindcss.com'));
  assert.ok(result.document.includes('images.unsplash.com'));
  const marker = '<script type="module">';
  const start = result.document.indexOf(marker);
  const end = result.document.indexOf('</script>', start + marker.length);
  assert.ok(start >= 0 && end > start, 'iframe module script should exist');
  const moduleScript = result.document.slice(start + marker.length, end);
  assert.doesNotThrow(() => new Function('return (async () => {' + moduleScript + '})()'));
});
test('instant TSX preview declines projects without a supported React entry', () => {
  assert.equal(buildInstantTsxPreview({ 'index.html': '<h1>Static</h1>' }).supported, false);
});
test('workspace preview refreshes on saved events and exposes active tab contrast', () => {
  const source = fs.readFileSync(new URL('../components/ide/WorkspaceBuilderSplit.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('bram:workspace-saved'));
  assert.ok(source.includes('setPreviewFiles(next as Record<string,string>)'));
  assert.ok(source.includes('bg-white text-neutral-950 font-semibold'));
  assert.ok(source.includes('buildInstantTsxPreview(previewFiles)'));
});
test('initial website builds target a cohesive 4–5 file implementation', () => {
  const source = fs.readFileSync(new URL('../lib/agents/website-builder.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('INITIAL BUILD — COMPLETE MULTI-FILE WEBSITE'));
  assert.ok(source.includes('4–5 meaningful'));
  assert.ok(source.includes('450–650 lines'));
  assert.ok(source.includes('src/components/OrderDrawer.tsx'));
});
