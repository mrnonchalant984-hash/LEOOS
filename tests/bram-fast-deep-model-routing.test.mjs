import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const routing = await read('lib/bram/routing.ts');

test('Auto routes all Bram modes through current Flash-Lite with different reasoning levels', () => {
  assert.ok(routing.includes("const approvedLiteModel = 'google/gemini-3.5-flash-lite';"));
  assert.ok(routing.includes("const approvedFastModel = 'google/gemini-3.5-flash-lite';"));
  assert.ok(routing.includes("const approvedReasoningModel = 'google/gemini-3.5-flash-lite';"));
  assert.ok(routing.includes("? approvedReasoningModel"));
  assert.ok(routing.includes("? approvedFastModel"));
  assert.ok(routing.includes(": approvedLiteModel"));
});

test('each Bram model uses its required Gemini secondary and one matching Groq fallback under 4,500 tokens', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 4499), ['google/gemini-3.1-flash-lite', 'groq/openai/gpt-oss-20b']);
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'qwen/qwen3-32b', 4499), ['google/gemini-3.1-flash-lite', 'groq/qwen/qwen3-32b']);
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-120b', 4499), ['google/gemini-3.1-flash-lite', 'groq/openai/gpt-oss-120b']);
});

test('payloads at or above 4,500 tokens never receive a Groq fallback', () => {
  const configured = () => true;
  for (const tokens of [4500, 4501, 9000]) {
    assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', tokens), ['google/gemini-3.1-flash-lite']);
  }
});

test('Fast and Deep thinking levels are forwarded to all Gemini text and tool continuations', async () => {
  const route = await read('app/api/chat/route.ts');
  const provider = await read('lib/ai/provider-registry.ts');
  assert.match(route, /thinkingLevel/);
  assert.match(route, /\? 'MEDIUM'/);
  assert.match(provider, /const thinkingConfig = \{ thinkingLevel \} as unknown as GenerateContentConfig\['thinkingConfig'\]/);
  assert.ok((provider.match(/getGeminiThinkingConfig\(request, resolved\.model\)/g) || []).length >= 6);
});
