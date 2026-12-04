import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { test } from 'node:test';
import { isSafeZipEntryPath } from '../lib/ide-files.ts';

test('safe JSZip original-name metadata does not reject ordinary project files', async () => {
  const archive = new JSZip();
  archive.file('index.html', '<!doctype html><title>Bakery</title>');
  archive.file('src/app/page.tsx', 'export default function Page() {}');
  const bytes = await archive.generateAsync({ type: 'nodebuffer' });
  const loaded = await JSZip.loadAsync(bytes, { createFolders: false });

  for (const entryPath of ['index.html', 'src/app/page.tsx']) {
    const entry = loaded.file(entryPath);
    assert.ok(entry, `expected ${entryPath} to be present`);
    const originalName = typeof entry.unsafeOriginalName === 'string' ? entry.unsafeOriginalName : entry.name;
    assert.equal(isSafeZipEntryPath(originalName.replace(/\/$/, ''), entry.name.replace(/\/$/, '')), true);
  }
});

test('ZIP path validation rejects traversal, absolute, drive, backslash and rewritten paths', () => {
  assert.equal(isSafeZipEntryPath('../outside.txt', 'outside.txt'), false);
  assert.equal(isSafeZipEntryPath('/etc/passwd', '/etc/passwd'), false);
  assert.equal(isSafeZipEntryPath('C:/Windows/win.ini', 'C:/Windows/win.ini'), false);
  assert.equal(isSafeZipEntryPath('src\\..\\secret.txt', 'secret.txt'), false);
  assert.equal(isSafeZipEntryPath('./index.html', 'index.html'), false);
  assert.equal(isSafeZipEntryPath('src/page.tsx', 'src/page.tsx'), true);
});
