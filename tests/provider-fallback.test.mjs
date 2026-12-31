import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ModelProviderError, resolveModel } from '../lib/ai/model-catalog.ts';
import { generateWithExplicitFallback, getSafeFallbackModels, isRetryableProviderFailure } from '../lib/ai/provider-fallback.ts';

test('Bram Fast falls back to an independent Groq provider after Gemini 429', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['google/gemini-4-hydrogen', 'groq/qwen/qwen3-32b'],
    async model => {
      calls.push(model);
      if (model === 'google/gemini-3.5-flash-lite') throw new ModelProviderError('Gemini quota exceeded', 429, true);
      return { text: 'recovered' };
    },
    () => true,
    { preferCrossProviderOnTransientFailure: true },
  );
  assert.deepEqual(calls, ['google/gemini-4-hydrogen', 'groq/qwen/qwen3-32b']);
  assert.equal(outcome.fallback_used, true);
  assert.equal(outcome.result.text, 'recovered');
});

test('provider restrictions prevent Groq from handling Google-grounded or image requests', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['groq/qwen/qwen3-32b', 'google/gemini-3.5-flash-lite'],
    async model => { calls.push(model); if (model.endsWith('gemini-2.5-flash')) throw new ModelProviderError('Gemini unavailable', 503); return { ok: true }; },
    () => true,
    { allowedFallbackProviders: ['google'] },
  );
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.5-flash-lite']);
  assert.equal(outcome.model, 'google/gemini-3.5-flash-lite');
});

test('does not retry after a tool side effect has started', async () => {
  const calls = [];
  let sideEffectStarted = false;
  await assert.rejects(generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite', ['groq/qwen/qwen3-32b'],
    async model => { calls.push(model); sideEffectStarted = true; throw new ModelProviderError('tool turn failed', 503); },
    () => true,
    { shouldFallbackOnError: () => !sideEffectStarted },
  ), /tool turn failed/);
  assert.deepEqual(calls, ['google/gemini-4-hydrogen']);
});

test('recognizes retryable provider failures but not authentication or invalid-model failures', () => {
  for (const status of [408, 409, 429, 500, 503, 504]) assert.equal(isRetryableProviderFailure(new ModelProviderError('retry', status)), true);
  for (const status of [400, 401, 403, 404]) assert.equal(isRetryableProviderFailure(new ModelProviderError('do not retry', status)), false);
  assert.equal(isRetryableProviderFailure(new TypeError('fetch failed', { cause: { code: 'ETIMEDOUT' } })), true);
});

test('Groq fallback is available for normal prompt sizes below the 64k budget', () => {
  const configured = () => true;
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'qwen/qwen3-32b', 63_999, 64_000),
    ['google/gemini-4-hydrogen', 'groq/qwen/qwen3-32b'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'qwen/qwen3-32b', 64_000, 64_000),
    ['google/gemini-3.5-flash-lite'],
  );
});

test('model preferences and identifiers resolve to active model IDs only', () => {
  assert.deepEqual(resolveModel('bram_lite'), { provider: 'google', model: 'gemini-2.5-flash-lite' });
  assert.deepEqual(resolveModel('bram_fast'), { provider: 'google', model: 'gemini-2.5-flash' });
  assert.deepEqual(resolveModel('bram_pro'), { provider: 'google', model: 'gemini-2.5-pro' });
  assert.throws(() => resolveModel('google/gemini-3.8-flash'), /approved Gemini/i);
});

test('an unconfigured Gemini primary tries the configured independent provider', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite', ['google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-20b'],
    async model => { calls.push(model); return { model }; },
    provider => provider === 'groq',
  );
  assert.deepEqual(calls, ['groq/openai/gpt-oss-20b']);
  assert.equal(result.fallback_used, true);
});
