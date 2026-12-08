import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Studio history returns durable authenticated media routes, not expiring signed URLs', () => {
  const history = read('app/api/studio/history/route.ts');
  assert.match(history, /url: `\/api\/media\/\$\{encodeURIComponent\(asset\.id\)\}\?view=1`/);
  assert.doesNotMatch(history, /createSignedUrl/);
});

test('Studio active previews reuse durable asset URLs from history', () => {
  const studio = read('components/studio/StudioWorkspace.tsx');
  assert.match(studio, /const savedAsset = history\.assets\.find\(asset => asset\.id === assetId\)/);
  assert.match(studio, /setActiveAsset\(savedAsset\)/);
});

test('Saved artifact gallery accepts authenticated same-origin media URLs', () => {
  const artifacts = read('components/WorkspaceArtifacts.tsx');
  assert.match(artifacts, /typeof item\.url === 'string' && item\.url\.length > 0/);
});

test('Bram chat image preview retries failed requests and offers the saved asset route', () => {
  const component = read('components/bram/ChatGeneratedImage.tsx');
  const widget = read('components/LEOWidget.tsx');
  assert.match(component, /if \(attempt < 2\) setAttempt/);
  assert.match(component, /Retry image/);
  assert.match(component, /Open saved image/);
  assert.match(widget, /<ChatGeneratedImage src=\{m\.image\} assetId=\{m\.assetId\} \/>/);
});
