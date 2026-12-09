import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInstantBrowserPreview } from '../lib/ide/browser-preview.ts';

test('instant preview inlines local stylesheet and classic script into an isolated document', () => {
  const result = buildInstantBrowserPreview({
    'index.html': '<!doctype html><html><head><link rel="stylesheet" href="./styles.css"></head><body><main>hello</main><script src="./app.js"></script></body></html>',
    'styles.css': 'main { color: red; }',
    'app.js': 'document.querySelector("main").dataset.ready = "yes";',
  });
  assert.equal(result.supported, true);
  if (!result.supported) return;
  assert.match(result.document, /main \{ color: red; \}/);
  assert.match(result.document, /dataset\.ready = "yes"/);
  assert.match(result.document, /default-src 'none'/);
  assert.match(result.document, /connect-src 'none'/);
  assert.match(result.document, /form-action 'none'/);
  assert.match(result.document, /braverton-preview-error/);
});

test('instant preview refuses missing or oversized root HTML', () => {
  assert.deepEqual(buildInstantBrowserPreview({ 'app/page.tsx': 'export default function Page() {}' }), {
    supported: false,
    reason: 'Add a root index.html to use instant browser preview.',
  });
  assert.equal(buildInstantBrowserPreview({ 'index.html': 'x'.repeat(1_500_001) }).supported, false);
});

test('instant preview removes non-local and unresolved assets instead of fetching them', () => {
  const result = buildInstantBrowserPreview({
    'index.html': '<html><head><link rel="stylesheet" href="https://outside.example/app.css"></head><body><script src="https://outside.example/app.js"></script></body></html>',
    'app.css': 'body { color: red }',
    'app.js': 'alert("should not be inlined")',
  });
  assert.equal(result.supported, true);
  if (!result.supported) return;
  assert.doesNotMatch(result.document, /outside\.example/);
  assert.doesNotMatch(result.document, /should not be inlined/);
});
