import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public metadata and installable app use Braverton as the canonical product name', async () => {
  const [layout, seo, manifest] = await Promise.all([
    read('../app/layout.tsx'),
    read('../lib/seo.ts'),
    read('../public/manifest.webmanifest'),
  ]);

  assert.match(seo, /SITE_NAME\s*=\s*['"]Braverton['"]/);
  assert.match(seo, /SITE_TITLE\s*=\s*['"]Braverton/);
  assert.match(layout, /template:\s*['"]%s \| Braverton['"]/);
  assert.match(layout, /name:\s*SITE_NAME/);
  assert.doesNotMatch(layout, /alternateName:/i);
  assert.match(manifest, /"short_name":"Braverton"/);
  assert.match(manifest, /"name":"Braverton/);
});
