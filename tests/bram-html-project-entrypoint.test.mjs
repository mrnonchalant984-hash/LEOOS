import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const widget = read('components/LEOWidget.tsx');
const previewRoute = read('app/api/workspaces/[id]/preview/route.ts');
const previewAssets = read('lib/cloudflare-preview/static-assets.ts');

test('Bram saves a complete HTML document as the root preview entry point', () => {
  assert.match(widget, /const isCompleteHtmlDocument = \/\^\(\?:<!doctype\\s\+html/);
  assert.match(widget, /\? "index\\.html"/);
  assert.match(widget, /src\/generated\/bram-response-/);
});

test('preview recovers historical full HTML documents stored with TSX extensions without mutating source', () => {
  assert.match(previewAssets, /export function recoverHtmlPreviewEntry/);
  assert.match(previewAssets, /files\['index\.html'\] = candidates\[0\]\[1\]/);
  assert.match(previewRoute, /const compatiblePreviewSource = recoverHtmlPreviewEntry\(previewSource\) \|\| previewSource/);
  assert.match(previewRoute, /createInstantReactPreviewFiles\(compatiblePreviewSource\)/);
  assert.match(previewRoute, /ensureNextJsPreviewScaffold\(compatiblePreviewSource\)/);
});
