import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Bram live preview exposes desktop, tablet and mobile viewport modes', async () => {
  const preview = await read('components/BramWorkspacePreview.tsx');
  assert.match(preview, /useState<'desktop' \| 'tablet' \| 'mobile'>/);
  assert.match(preview, /aria-label="Tablet preview"/);
  assert.match(preview, /w-\[768px\] max-w-full/);
  assert.match(preview, /w-\[390px\] max-w-full/);
});

test('split workspace builder exposes desktop, tablet and mobile viewport modes', async () => {
  const builder = await read('components/ide/WorkspaceBuilderSplit.tsx');
  assert.match(builder, /useState<'desktop'\|'tablet'\|'mobile'>/);
  assert.match(builder, /aria-label="Tablet preview"/);
  assert.match(builder, /w-\[768px\] max-w-full/);
  assert.match(builder, /w-\[390px\] max-w-full/);
});
