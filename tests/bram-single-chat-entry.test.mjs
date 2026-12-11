import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Bram has one canonical full-screen chat entry at /app, never a site-wide floating launcher', async () => {
  const chrome = await read('components/StoreChrome.tsx');
  const globalLauncher = await read('components/GlobalLEOWidget.tsx');
  const appPage = await read('app/app/page.tsx');
  const appEntry = await read('components/AppWorkspaceEntry.tsx');

  assert.doesNotMatch(chrome, /GlobalLEOWidget/);
  assert.doesNotMatch(chrome, /Open Bram chat/);
  assert.match(appPage, /AppWorkspaceEntry/);
  assert.match(appEntry, /<LEOWidget full/);
  assert.doesNotMatch(appEntry, /GlobalLEOWidget/);
  assert.match(globalLauncher, /fixed bottom-5 right-5/);
});
