import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { ModelProviderError } from '../lib/ai/model-catalog.ts';
import { generateWithExplicitFallback, getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';

const configured = () => true;

test('website-build prompts can use the approved Groq fallback after Gemini alternatives', () => {
  const models = getSafeFallbackModels(
    'google/gemini-3.8-flash',
    undefined,
    false,
    configured,
    undefined,
    undefined,
    12_000,
    18_000,
  );

  assert.deepEqual(models, [
    'google/gemini-helium',
    'google/gemini-3.5-flash-lite',
    'groq/qwen/qwen3-32b',
  ]);
});

test('Groq fallback remains excluded for oversized or multimodal prompt estimates', () => {
  const oversized = getSafeFallbackModels(
    'google/gemini-3.8-flash',
    undefined, false, configured, undefined, undefined, 18_000, 18_000,
  );
  const multimodal = getSafeFallbackModels(
    'google/gemini-3.8-flash',
    undefined, false, configured, undefined, undefined, Number.POSITIVE_INFINITY, 18_000,
  );

  assert.deepEqual(oversized, ['google/gemini-helium', 'google/gemini-3.5-flash-lite']);
  assert.deepEqual(multimodal, ['google/gemini-helium', 'google/gemini-3.5-flash-lite']);
});

test('a pre-tool Gemini 429 can recover through the tool-capable Groq fallback', async () => {
  const candidates = getSafeFallbackModels(
    'google/gemini-3.8-flash',
    undefined, false, configured, undefined, undefined, 12_000, 18_000,
  );
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.8-flash',
    candidates,
    async model => {
      calls.push(model);
      if (model.startsWith('google/')) throw new ModelProviderError('rate limited', 429);
      return { text: 'Website scaffold generated.' };
    },
    configured,
    { allowedFallbackProviders: ['google', 'groq'] },
  );

  assert.deepEqual(calls, [
    'google/gemini-3.8-flash',
    'google/gemini-helium',
    'google/gemini-3.5-flash-lite',
    'groq/qwen/qwen3-32b',
  ]);
  assert.equal(outcome.model, 'groq/qwen/qwen3-32b');
  assert.equal(outcome.result.text, 'Website scaffold generated.');
  assert.equal(outcome.fallback_used, true);
});

test('chat route keeps Groq fallback bounded and forbids replay after tool execution begins', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');

  assert.match(route, /BUILD_GROQ_FALLBACK_MAX_INPUT_TOKENS = 18_000/);
  assert.match(route, /allowedFallbackProviders: \['google', 'groq'\]/);
  assert.match(route, /shouldFallbackOnError: \(\) => !request\.signal\?\.aborted && toolExecutionState\.toolCallCount === 0/);
  assert.match(route, /maxOutputTokens: buildMode \? 8192/);
  assert.match(route, /browserWorkflow \|\| webResearchWorkflow \? BUILD_GROQ_FALLBACK_MAX_INPUT_TOKENS : 4_500/);
});
