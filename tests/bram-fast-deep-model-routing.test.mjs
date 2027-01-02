import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const routing = await read('lib/bram/routing.ts');

test('Auto routes ordinary chat to Flash-Lite and software engineering work to Gemini Hydrogen', () => {
  assert.ok(routing.includes("const approvedLiteModel = 'google/gemini-3.5-flash-lite';"));
  assert.ok(routing.includes("const approvedFastModel = 'google/gemini-3.5-flash-lite';"));
  assert.ok(routing.includes("getDefaultTextModel('coding')"));
  assert.doesNotMatch(routing, /gemini-3\.8-flash|approvedReasoningModel/);
});

test('fallback order is secondary Gemini, then xAI Grok, then Groq', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, undefined, 4499).slice(0, 5), [
    'google/gemini-4-hydrogen', 'xai/grok-3', 'xai/grok-3-mini',
    'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b',
  ]);
  assert.equal(getSafeFallbackModels('google/gemini-4-hydrogen', undefined, false, configured)[0], 'google/gemini-3.5-flash-lite');
});

test('payloads at or above the fallback token budget do not use external providers', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, undefined, 64_000, 64_000), ['google/gemini-4-hydrogen']);
});

test('chat API keeps its 60-second execution limit and detailed provider diagnostics', async () => {
  const route = await read('app/api/chat/route.ts');
  const provider = await read('lib/ai/provider-registry.ts');
  assert.match(route, /export const maxDuration = 60/);
  assert.match(route, /traceCanSeeProviderDiagnostics/);
  assert.match(provider, /message\.role === 'assistant' \? 'model' : 'user'/);
  assert.match(provider, /previous\.content \+= '\\n\\n'/);
});
