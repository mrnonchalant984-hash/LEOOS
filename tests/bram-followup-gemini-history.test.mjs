import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { appendCurrentGeminiUserTurn, normalizeCompletedGeminiConversation } from '../lib/ai/provider-registry.ts';

test('completed Gemini tool-call and response parts are summarized and removed from follow-up history', () => {
  const normalized = normalizeCompletedGeminiConversation([
    { role: 'user', parts: [{ text: 'Build the expense tracker.' }] },
    { role: 'model', parts: [{ functionCall: { name: 'save_project_files', args: { files: [{ path: 'app/page.tsx' }, { path: 'app/globals.css' }] } } }] },
    { role: 'user', parts: [{ functionResponse: { name: 'save_project_files', response: { success: true, verified_files: ['app/page.tsx', 'app/globals.css'] } } }] },
    { role: 'model', parts: [{ text: 'The project files were saved.' }] },
    { role: 'user', parts: [{ text: 'Make the header violet.' }] },
  ], [{ tool_name: 'save_project_files', success: true, result: 'persisted and read-back verified' }]);

  assert.deepEqual(normalized.map(turn => turn.role), ['user', 'model', 'user']);
  const serialized = JSON.stringify(normalized);
  assert.doesNotMatch(serialized, /functionCall|functionResponse/);
  assert.match(serialized, /save_project_files/);
  assert.ok(serialized.includes('Saved project file paths: app/page.tsx, app/globals.css'));
  assert.doesNotMatch(serialized, /persisted and read-back verified/);
});

test('consecutive user messages are merged and the current follow-up is appended to a restored checkpoint', () => {
  const normalized = normalizeCompletedGeminiConversation([
    { role: 'user', parts: [{ text: 'First instruction' }] },
    { role: 'user', parts: [{ text: 'Second instruction' }] },
    { role: 'model', parts: [{ text: 'Build complete' }] },
  ], []);
  assert.deepEqual(normalized.map(turn => turn.role), ['user', 'model']);
  assert.match(normalized[0].parts.map(part => part.text || '').join('\n'), /First instruction[\s\S]*Second instruction/);

  const continued = appendCurrentGeminiUserTurn(normalized, [
    { role: 'system', content: 'Bram system prompt' },
    { role: 'user', content: 'Yoooooooh' },
  ]);
  assert.deepEqual(continued.map(turn => turn.role), ['user', 'model', 'user']);
  assert.match(continued[2].parts.map(part => part.text || '').join('\n'), /Yoooooooh/);
});

test('chat route reports the exact upstream HTTP status and a bounded raw provider message', async () => {
  const source = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(source, /normalizeBramProviderHistory/);
  assert.match(source, /extractRawProviderMessage/);
  assert.match(source, /Upstream HTTP /);
  assert.match(source, /slice\(0, 200\)/);
  assert.match(source, /providerHistory/);
});


test('completed Gemini history remains plain-text, alternating and below the 64k context fallback threshold', () => {
  const contents = [];
  for (let index = 0; index < 18; index += 1) {
    contents.push({ role: 'user', parts: [{ text: 'User request ' + index + ' ' + 'x'.repeat(11_000) }] });
    contents.push({ role: 'model', parts: [{ text: 'Assistant summary ' + index + ' ' + 'y'.repeat(2_800) }] });
    contents.push({ role: 'model', parts: [{ functionCall: { name: 'save_project_files', args: { files: [{ path: 'app/page.tsx' }] } } }] });
    contents.push({ role: 'user', parts: [{ functionResponse: { name: 'save_project_files', response: { success: true, verified_files: ['app/page.tsx'] } } }] });
  }
  const normalized = normalizeCompletedGeminiConversation(contents, []);
  assert.ok(JSON.stringify(normalized).length < 40_000);
  assert.ok(normalized.length <= 24);
  assert.ok(normalized.every((turn, index) => index === 0 || turn.role !== normalized[index - 1].role));
  assert.doesNotMatch(JSON.stringify(normalized), /functionCall|functionResponse/);
});
