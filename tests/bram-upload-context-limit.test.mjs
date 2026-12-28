import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('uploaded document text is rejected above its context cap rather than silently truncated', async () => {
  const documents = await read('lib/chat-documents.ts');
  const upload = await read('app/api/chat/documents/route.ts');
  const chat = await read('app/api/chat/route.ts');
  assert.match(documents, /MAX_CHAT_DOCUMENT_TEXT = 320_000/);
  assert.match(documents, /cleaned\.length > MAX_CHAT_DOCUMENT_TEXT/);
  assert.doesNotMatch(documents, /return cleaned\.slice\(0, MAX_CHAT_DOCUMENT_TEXT\)/);
  assert.match(upload, /getBramUploadContextLimitMessage\(\)/);
  assert.match(upload, /oversizedContext \? 413/);
  assert.match(chat, /uploadedDocumentContextChars > MAX_BRAM_DOCUMENT_CONTEXT_CHARS/);
  assert.match(chat, /getBramUploadContextLimitMessage\(\)/);
  assert.match(chat, /message_too_long.*status: 400/);
});
