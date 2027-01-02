import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const routing = await read('lib/bram/routing.ts');

test('Auto routes ordinary chat to Flash-Lite and implementation work to Gemini 3.8 Flash', () => {
  assert.ok(routing.includes('getAutoChatModel()'));
  assert.ok(routing.includes('getAutoCodingModel()'));
  assert.ok(routing.includes("intent === 'architecture' && !implementationIntent"));
  assert.doesNotMatch(routing, /approvedFastModel|approvedLiteModel/);
});

test('fallback order is the alternate Gemini Flash model before external providers', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, undefined, 4499).slice(0, 5), [
    'google/gemini-3.8-flash', 'xai/grok-3', 'xai/grok-3-mini',
    'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b',
  ]);
  assert.equal(getSafeFallbackModels('google/gemini-3.8-flash', undefined, false, configured)[0], 'google/gemini-3.5-flash-lite');
});

test('payloads at or above the fallback token budget do not use external providers', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, undefined, 64_000, 64_000), ['google/gemini-3.8-flash']);
});

test('chat API keeps its 60-second execution limit and detailed provider diagnostics', async () => {
  const route = await read('app/api/chat/route.ts');
  const provider = await read('lib/ai/provider-registry.ts');
  assert.match(route, /export const maxDuration = 60/);
  assert.match(route, /traceCanSeeProviderDiagnostics/);
  assert.match(provider, /message\.role === 'assistant' \? 'model' : 'user'/);
  assert.match(provider, /previous\.content \+= '\\n\\n'/);
});
