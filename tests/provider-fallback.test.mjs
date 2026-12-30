import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ModelProviderError, resolveModel } from '../lib/ai/model-catalog.ts';
import { generateWithExplicitFallback, getSafeFallbackModel, getSafeFallbackModels, isRetryableProviderFailure } from '../lib/ai/provider-fallback.ts';

test('Gemini 3.5 primary failures advance to the alternate GA Gemini model first', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['google/gemini-3.8-flash', 'google/gemini-helium', 'groq/openai/gpt-oss-20b'],
    async model => {
      calls.push(model);
      if (model.endsWith('flash-lite')) throw new ModelProviderError('request too large', 413);
      return { text: 'recovered' };
    },
    () => true,
  );
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.8-flash']);
  assert.equal(result.model, 'google/gemini-3.8-flash');
  assert.equal(result.result.text, 'recovered');
});

test('builder fallback allow-list prevents Groq even when supplied as a candidate', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback('google/gemini-3.5-flash-lite', ['google/gemini-3.8-flash', 'google/gemini-helium', 'groq/openai/gpt-oss-20b'], async model => {
    calls.push(model); if (model.endsWith('flash-lite')) throw new ModelProviderError('temporary unavailable', 503); return { text: 'Gemini recovery' };
  }, () => true, { allowedFallbackProviders: ['google'] });
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.8-flash']);
  assert.equal(result.model, 'google/gemini-3.8-flash');
});

test('does not replay a failed model turn after a tool side effect started', async () => {
  const calls = [];
  let sideEffectStarted = false;
  await assert.rejects(generateWithExplicitFallback(
    'google/gemini-3.5-flash',
    ['google/gemini-3.5-flash-lite'],
    async model => {
      calls.push(model);
      sideEffectStarted = true;
      throw new ModelProviderError('response failed after tool call', 503);
    },
    () => true,
    { shouldFallbackOnError: () => !sideEffectStarted },
  ), /response failed after tool call/);
  assert.deepEqual(calls, ['google/gemini-3.5-flash']);
});

test('treats 413, 429, 503, 504 and network timeouts as retryable fallback triggers', () => {
  for (const status of [413, 429, 503, 504]) {
    assert.equal(isRetryableProviderFailure(new ModelProviderError('retryable provider failure', status)), true);
  }
  assert.equal(isRetryableProviderFailure(new TypeError('fetch failed', { cause: { code: 'ETIMEDOUT' } })), true);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('unauthorized', 401)), false);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('forbidden', 403)), false);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('model not found', 404)), false);
});

test('enforces the strict under-4,500-token Groq fallback threshold and Gemini-first order', () => {
  const alwaysConfigured = () => true;
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, alwaysConfigured, undefined, 'openai/gpt-oss-20b', 4499),
    ['google/gemini-3.8-flash', 'google/gemini-helium', 'groq/openai/gpt-oss-20b'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, alwaysConfigured, undefined, 'openai/gpt-oss-20b', 4500),
    ['google/gemini-3.8-flash', 'google/gemini-helium'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, alwaysConfigured),
    ['google/gemini-3.8-flash', 'google/gemini-helium'],
  );
});

test('uses the requested per-model Groq fallback only after its Gemini secondary', () => {
  const configured = () => true;
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash', undefined, false, configured, undefined, 'qwen/qwen3-32b', 1200),
    ['google/gemini-3.5-flash-lite', 'groq/qwen/qwen3-32b'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash', undefined, false, configured, undefined, 'openai/gpt-oss-120b', 1200),
    ['google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-120b'],
  );
  assert.equal(getSafeFallbackModel('google/gemini-3.5-flash-lite', undefined, false, configured), 'google/gemini-3.8-flash');
});

test('rejects unsupported and retired model identifiers before provider calls', () => {
  assert.deepEqual(resolveModel('bram_lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('bram_fast'), { provider: 'google', model: 'gemini-3.8-flash' });
  assert.deepEqual(resolveModel('bram_pro'), { provider: 'google', model: 'gemini-4-hydrogen' });
  assert.deepEqual(resolveModel('qwen/qwen3-32b'), { provider: 'groq', model: 'qwen/qwen3-32b' });
  assert.deepEqual(resolveModel('google/gemini-3.8-flash'), { provider: 'google', model: 'gemini-3.8-flash' });
  assert.deepEqual(resolveModel('google/gemini-4-neon'), { provider: 'google', model: 'gemini-4-neon' });
  assert.deepEqual(resolveModel('google/gemini-4-carbon'), { provider: 'google', model: 'gemini-4-carbon' });
  assert.ok(getSafeFallbackModels('google/gemini-4-hydrogen', undefined, false, () => true).every(model => !/gemini-4-(?:neon|carbon)/.test(model)));
  assert.throws(() => resolveModel('qwen/qwen3.8-27b'), /approved Gemini or Groq fallback registry/i);
});

test('keeps primary provider diagnostics out of fallback logs', async () => {
  const logs = [];
  const originalInfo = console.info;
  console.info = (...args) => logs.push(args.join(' '));
  try {
    await assert.rejects(generateWithExplicitFallback(
      'google/gemini-3.5-flash',
      ['google/gemini-3.5-flash-lite'],
      async model => {
        if (model.endsWith('flash')) throw new ModelProviderError('primary unavailable: do-not-log-this', 503);
        throw new ModelProviderError('fallback unavailable', 503);
      },
      () => true,
    ), /primary model gemini-3.5-flash and the available Gemini\/Groq fallback chain failed/);
    assert.ok(logs.some(line => line.includes('bram.ai.fallback.failure')));
    assert.ok(logs.every(line => !line.includes('do-not-log-this')));
  } finally { console.info = originalInfo; }
});


test('only explicitly widened requests can use Groq beyond the ordinary 4,500-token ceiling', () => {
  const configured = () => true;
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 4_500),
    ['google/gemini-3.8-flash', 'google/gemini-helium'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 15_999, 16_000),
    ['google/gemini-3.8-flash', 'google/gemini-helium', 'groq/openai/gpt-oss-20b'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 16_000, 16_000),
    ['google/gemini-3.8-flash', 'google/gemini-helium'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 20_000, 30_000),
    ['google/gemini-3.8-flash', 'google/gemini-helium'],
  );
});

test('ordinary chat-sized prompts above 4,500 tokens can still use the bounded Groq fallback', () => {
  const configured = () => true;
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 5_200, 16_000),
    ['google/gemini-3.8-flash', 'google/gemini-helium', 'groq/openai/gpt-oss-20b'],
  );
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, 'openai/gpt-oss-20b', 16_000, 16_000),
    ['google/gemini-3.8-flash', 'google/gemini-helium'],
  );
});

test('a Gemini 429 prefers the independent Groq provider before retrying Gemini models', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['google/gemini-3.8-flash', 'groq/openai/gpt-oss-20b'],
    async model => {
      calls.push(model);
      if (model === 'google/gemini-3.5-flash-lite') throw new ModelProviderError('Gemini quota reached', 429, true);
      return { text: 'recovered through independent provider' };
    },
    () => true,
    { preferCrossProviderOnTransientFailure: true },
  );
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-20b']);
  assert.equal(outcome.model, 'groq/openai/gpt-oss-20b');
  assert.equal(outcome.result.text, 'recovered through independent provider');
});

test('a Gemini 413 keeps the existing Gemini-first fallback order', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['google/gemini-3.8-flash', 'groq/openai/gpt-oss-20b'],
    async model => {
      calls.push(model);
      if (model === 'google/gemini-3.5-flash-lite') throw new ModelProviderError('Gemini rejected the payload size', 413, true);
      return { text: 'recovered' };
    },
    () => true,
    { preferCrossProviderOnTransientFailure: true },
  );
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.8-flash']);
  assert.equal(outcome.model, 'google/gemini-3.8-flash');
});


test('a Gemini timeout prefers the independent provider before same-provider retries', async () => {
  const calls = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['google/gemini-3.8-flash', 'groq/openai/gpt-oss-20b'],
    async model => {
      calls.push(model);
      if (model === 'google/gemini-3.5-flash-lite') throw new ModelProviderError('Gemini request timed out', 504, true);
      return { text: 'recovered after timeout' };
    },
    () => true,
    { preferCrossProviderOnTransientFailure: true },
  );
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-20b']);
  assert.equal(outcome.model, 'groq/openai/gpt-oss-20b');
});
