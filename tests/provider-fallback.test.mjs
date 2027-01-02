import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ModelProviderError, recordModelHealth, resolveModel } from '../lib/ai/model-catalog.ts';
import { generateWithExplicitFallback, getSafeFallbackModels, isRetryableProviderFailure } from '../lib/ai/provider-fallback.ts';

const PRIMARY = 'google/gemini-3.5-flash-lite';
const SECONDARY = 'google/gemini-3.8-flash';

test('Gemini Flash-Lite recovers through the secondary Gemini coding model after a transient failure', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    PRIMARY,
    [SECONDARY, 'xai/grok-3', 'groq/qwen/qwen3.8-27b'],
    async model => {
      calls.push(model);
      if (model === PRIMARY) throw new ModelProviderError('Gemini quota exceeded', 429, true);
      return { text: 'recovered' };
    },
    () => true,
    {},
  );
  assert.deepEqual(calls, [PRIMARY, SECONDARY]);
  assert.equal(outcome.fallback_used, true);
  assert.equal(outcome.result.text, 'recovered');
});

test('a model-specific 404 immediately rotates to the next Gemini model without retrying the missing model', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    PRIMARY,
    [SECONDARY],
    async model => {
      calls.push(model);
      if (model === PRIMARY) throw new ModelProviderError('models/gemini-3.5-flash-lite not found', 404, true);
      return { text: 'recovered from model 404' };
    },
    () => true,
  );
  assert.deepEqual(calls, [PRIMARY, SECONDARY]);
  assert.equal(outcome.fallback_used, true);
  assert.equal(outcome.result.text, 'recovered from model 404');
});

test('xAI Grok is attempted after the secondary Gemini model when cross-provider priority is enabled', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    PRIMARY,
    [SECONDARY, 'xai/grok-3', 'groq/qwen/qwen3.8-27b'],
    async model => {
      calls.push(model);
      if (model === PRIMARY) throw new ModelProviderError('Gemini unavailable', 503);
      if (model === SECONDARY) throw new ModelProviderError('Hydrogen unavailable', 503);
      return { model };
    },
    () => true,
    { preferCrossProviderOnTransientFailure: true, maxTransientRetries: 0 },
  );
  assert.deepEqual(calls, [PRIMARY, 'xai/grok-3']);
  assert.equal(outcome.model, 'xai/grok-3');
});

test('missing fallback pricing skips that model and continues to the next priced provider', async () => {
  const calls = [];
  const missingPrice = Object.assign(new Error('No verified price for this model'), { code: 'model_pricing_missing' });
  const outcome = await generateWithExplicitFallback(
    PRIMARY,
    ['xai/grok-3', 'groq/openai/gpt-oss-120b'],
    async model => {
      calls.push(model);
      if (model === PRIMARY) throw new ModelProviderError('Gemini quota exceeded', 429, true);
      if (model === 'xai/grok-3') throw missingPrice;
      return { model };
    },
    () => true,
    { preferCrossProviderOnTransientFailure: true, maxTransientRetries: 0 },
  );
  assert.deepEqual(calls, [PRIMARY, 'xai/grok-3', 'groq/openai/gpt-oss-120b']);
  assert.equal(outcome.model, 'groq/openai/gpt-oss-120b');
});

test('provider restrictions prevent xAI and Groq from handling Google-grounded or image requests', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    PRIMARY,
    ['xai/grok-3', 'groq/qwen/qwen3.8-27b', SECONDARY],
    async model => {
      calls.push(model);
      if (model === PRIMARY) throw new ModelProviderError('Gemini unavailable', 503);
      return { ok: true };
    },
    () => true,
    { allowedFallbackProviders: ['google'], maxTransientRetries: 0 },
  );
  assert.deepEqual(calls, [PRIMARY, SECONDARY]);
  assert.equal(outcome.model, SECONDARY);
});

test('does not retry after the caller marks an ambiguous tool side effect unsafe', async () => {
  const calls = [];
  let sideEffectStarted = false;
  await assert.rejects(generateWithExplicitFallback(
    PRIMARY,
    ['groq/qwen/qwen3.8-27b'],
    async model => {
      calls.push(model);
      sideEffectStarted = true;
      throw new ModelProviderError('tool turn failed', 503);
    },
    () => true,
    { maxTransientRetries: 0, shouldFallbackOnError: () => !sideEffectStarted },
  ), /tool turn failed/);
  assert.deepEqual(calls, [PRIMARY]);
});

test('recognizes transient provider failures but not context, authentication or invalid-model failures', () => {
  for (const status of [408, 409, 429, 500, 503, 504]) {
    assert.equal(isRetryableProviderFailure(new ModelProviderError('retry', status)), true);
  }
  for (const status of [400, 401, 403, 404, 413]) {
    assert.equal(isRetryableProviderFailure(new ModelProviderError('do not retry', status)), false);
  }
  assert.equal(isRetryableProviderFailure(new TypeError('fetch failed', { cause: { code: 'ETIMEDOUT' } })), true);
});

test('external fallbacks are available below, but not at or above, the 64k token budget', () => {
  const configured = () => true;
  const below = getSafeFallbackModels(PRIMARY, undefined, false, configured, undefined, undefined, 63_999, 64_000);
  assert.deepEqual(below, [
    SECONDARY, 'xai/grok-3', 'xai/grok-3-mini',
    'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b', 'groq/openai/gpt-oss-20b',
  ]);
  assert.deepEqual(getSafeFallbackModels(PRIMARY, undefined, false, configured, undefined, undefined, 64_000, 64_000), [SECONDARY]);
});


test('fallback selection skips a Gemini model marked unavailable in the recent health window', () => {
  const configured = () => true;
  try {
    recordModelHealth(SECONDARY, false, 503);
    const fallbacks = getSafeFallbackModels(PRIMARY, undefined, false, configured, undefined, undefined, 0, 64_000);
    assert.notEqual(fallbacks[0], SECONDARY);
    assert.ok(fallbacks.includes('xai/grok-3'));
  } finally {
    recordModelHealth(SECONDARY, true);
  }
});

test('branded model preferences resolve only to the active Flash-Lite and Hydrogen models', () => {
  assert.deepEqual(resolveModel('bram_lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('bram_fast'), { provider: 'google', model: 'gemini-3.8-flash' });
  assert.deepEqual(resolveModel('bram_pro'), { provider: 'google', model: 'gemini-4-hydrogen' });
  assert.deepEqual(resolveModel('google/gemini-3.8-flash'), { provider: 'google', model: 'gemini-3.8-flash' });
});

test('an unconfigured Gemini primary tries the configured independent Groq provider', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback(
    PRIMARY, [SECONDARY, 'groq/openai/gpt-oss-20b'],
    async model => { calls.push(model); return { model }; },
    provider => provider === 'groq',
  );
  assert.deepEqual(calls, ['groq/openai/gpt-oss-20b']);
  assert.equal(result.fallback_used, true);
});
