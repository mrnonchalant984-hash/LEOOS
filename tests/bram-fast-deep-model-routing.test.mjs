import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const routing = await read('lib/bram/routing.ts');

test('Auto routes lightweight chat to Flash-Lite and coding or complex work to Gemini 2.5 Flash', () => {
  assert.ok(routing.includes("const approvedLiteModel = 'google/gemini-2.5-flash-lite';"));
  assert.ok(routing.includes("const approvedFastModel = 'google/gemini-2.5-flash';"));
  assert.ok(routing.includes("const approvedReasoningModel = 'google/gemini-2.5-flash';"));
});

test('each speed mode has a supported Gemini secondary and Groq fallback', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-2.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 4499), ['google/gemini-2.5-flash', 'groq/openai/gpt-oss-20b']);
  assert.deepEqual(getSafeFallbackModels('google/gemini-2.5-flash', undefined, false, configured, undefined, 'qwen/qwen3-32b', 4499), ['google/gemini-2.5-flash-lite', 'groq/qwen/qwen3-32b']);
});

test('payloads at or above the fallback token budget do not use Groq', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-2.5-flash', undefined, false, configured, undefined, 'qwen/qwen3-32b', 16_000, 16_000), ['google/gemini-2.5-flash-lite']);
});

test('chat API keeps its 60-second execution limit and detailed Gemini diagnostics', async () => {
  const route = await read('app/api/chat/route.ts');
  const provider = await read('lib/ai/provider-registry.ts');
  assert.match(route, /export const maxDuration = 60/);
  assert.match(route, /upstream_error: upstreamDetails/);
  assert.match(route, /diagnostic_hint: diagnosticHint/);
  assert.match(route, /traceCanSeeProviderDiagnostics/);
  assert.match(provider, /message\.role === 'assistant' \? 'model' : 'user'/);
  assert.match(provider, /previous\.content \+= '\\n\\n'/);
});
