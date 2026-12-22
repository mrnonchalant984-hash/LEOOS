import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ModelProviderError, resolveModel } from '../lib/ai/model-catalog.ts';
import { generateWithExplicitFallback, getSafeFallbackModel, getSafeFallbackModels, isRetryableProviderFailure } from '../lib/ai/provider-fallback.ts';

test('retries a transient primary overload once before moving to the next free model', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback('google/gemini-3.5-flash-lite', ['google/gemini-3.8-flash', 'google/gemini-4-hydrogen'], async model => {
    calls.push(model);
    if (model.endsWith('3.5-flash-lite') && calls.filter(item => item === model).length <= 2) throw new ModelProviderError('rate limited', 429);
    return { text: 'fallback response' };
  }, () => true);
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.5-flash-lite', 'google/gemini-3.8-flash']);
  assert.equal(result.model, 'google/gemini-3.8-flash');
  assert.equal(result.fallback_used, true);
  assert.equal(result.result.text, 'fallback response');
});

test('does not replay a failed model turn after a tool side effect started', async () => {
  const calls = [];
  let sideEffectStarted = false;
  await assert.rejects(generateWithExplicitFallback(
    'google/gemini-3.8-flash',
    'google/gemini-3.5-flash-lite',
    async model => {
      calls.push(model);
      sideEffectStarted = true;
      throw new ModelProviderError('response failed after tool call', 503);
    },
    () => true,
    { shouldFallbackOnError: () => !sideEffectStarted },
  ), /response failed after tool call/);
  assert.deepEqual(calls, ['google/gemini-3.8-flash']);
});

test('walks the full three-model chain after each model exhausts its overload retry', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['google/gemini-3.8-flash', 'google/gemini-4-hydrogen', 'google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b', 'groq/openai/gpt-oss-20b'],
    async model => {
      calls.push(model);
      if (!model.endsWith('gemini-4-hydrogen')) throw new ModelProviderError('temporary provider failure', 503);
      return { text: 'recovered' };
    },
    () => true,
  );
  assert.deepEqual(calls, [
    'google/gemini-3.5-flash-lite', 'google/gemini-3.5-flash-lite',
    'google/gemini-3.8-flash', 'google/gemini-3.8-flash',
    'google/gemini-4-hydrogen',
  ]);
  assert.equal(result.model, 'google/gemini-4-hydrogen');
  assert.equal(result.result.text, 'recovered');
});

test('does not retry the same fallback after an authorization failure', async () => {
  const calls = [];
  await assert.rejects(generateWithExplicitFallback(
    'google/gemini-3.8-flash',
    'google/gemini-3.5-flash-lite',
    async model => {
      calls.push(model);
      if (model.endsWith('gemini-3.8-flash')) throw new ModelProviderError('primary temporarily unavailable', 503);
      throw new ModelProviderError('fallback credential rejected', 403);
    },
    () => true,
    { maxFallbackAttempts: 2 },
  ), /fallback credential rejected/);
  assert.deepEqual(calls, ['google/gemini-3.8-flash', 'google/gemini-3.8-flash', 'google/gemini-3.5-flash-lite']);
});

test('does not hide authentication, permission, or model-not-found failures behind fallback', () => {
  assert.equal(isRetryableProviderFailure(new ModelProviderError('unauthorized', 401)), false);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('forbidden', 403)), false);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('model not found', 404)), false);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('rate limited', 429)), true);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('bad gateway', 502)), true);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('temporary outage', 503)), true);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('gateway timeout', 504)), true);
});

test('rejects paid or unapproved model identifiers before calling a provider', async () => {
  let calls = 0;
  await assert.rejects(
    generateWithExplicitFallback('openai/gpt-4o-mini', 'google/gemini-3.5-flash-lite', async () => { calls++; }, () => true),
    /approved Gemini|Only Gemini/i,
  );
  assert.equal(calls, 0);
  assert.throws(() => resolveModel('gemini-2.5-flash'), /free-tier Gemini registry/i);
  assert.throws(() => resolveModel('gemini-2.5-flash-lite'), /free-tier Gemini registry/i);
  assert.equal(resolveModel('gemini-3.8-flash').model, 'gemini-3.8-flash');
});

test('retries network failures only and treats client errors as non-retryable', () => {
  assert.equal(isRetryableProviderFailure(new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } })), true);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('bad request', 400)), false);
});

test('falls back after an explicit Gemini model-not-available HTTP 400, but not generic bad requests', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['google/gemini-3.8-flash', 'google/gemini-4-hydrogen'],
    async model => {
      calls.push(model);
      if (model.endsWith('3.5-flash-lite')) throw new ModelProviderError('Gemini model gemini-3.5-flash-lite not found', 400, true);
      return { text: 'recovered on supported model' };
    },
    () => true,
  );
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.8-flash']);
  assert.equal(result.model, 'google/gemini-3.8-flash');
  assert.equal(result.result.text, 'recovered on supported model');
  assert.equal(isRetryableProviderFailure(new ModelProviderError('invalid request payload', 400)), false);
  assert.equal(isRetryableProviderFailure(new ModelProviderError('model not found', 400, true)), true);
});

test('logs fallback metadata without exposing the primary provider error text', async () => {
  const logs = [];
  const originalInfo = console.info;
  console.info = (...args) => logs.push(args.join(' '));
  try {
    await assert.rejects(generateWithExplicitFallback(
      'google/gemini-3.8-flash',
      'google/gemini-3.5-flash-lite',
      async model => {
        throw new ModelProviderError(model.includes('3.1') ? 'primary unavailable: do-not-log-this' : 'fallback unavailable', 503);
      },
      () => true,
    ), /primary model gemini-3.8-flash and the available Gemini\/Groq fallback chain failed/);
    assert.ok(logs.some(line => line.includes('bram.ai.fallback.failure')));
    assert.ok(logs.every(line => !line.includes('do-not-log-this')));
  } finally { console.info = originalInfo; }
});

test('selects the canonical ordered Gemini and Groq fallback chain', () => {
  assert.deepEqual(
    getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, () => true),
    ['google/gemini-3.8-flash', 'google/gemini-4-hydrogen', 'google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b', 'groq/openai/gpt-oss-20b'],
  );
  assert.equal(
    getSafeFallbackModel('google/gemini-3.5-flash-lite', undefined, false, () => true),
    'google/gemini-3.8-flash',
  );
  assert.equal(resolveModel('gemini-4-hydrogen').model, 'gemini-4-hydrogen');
  assert.deepEqual(resolveModel('openai/gpt-oss-120b'), { provider: 'groq', model: 'openai/gpt-oss-120b' });
  assert.deepEqual(resolveModel('qwen/qwen3.8-27b'), { provider: 'groq', model: 'qwen/qwen3.8-27b' });
  assert.deepEqual(resolveModel('openai/gpt-oss-20b'), { provider: 'groq', model: 'openai/gpt-oss-20b' });
});

test('appends the three configured Groq model IDs after the Gemini chain', () => {
  const previous = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-groq-key';
  try {
    assert.deepEqual(
      getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, () => true),
      [
        'google/gemini-3.8-flash',
        'google/gemini-4-hydrogen',
        'google/gemini-3.5-flash-lite',
        'groq/openai/gpt-oss-120b',
        'groq/qwen/qwen3.8-27b',
        'groq/openai/gpt-oss-20b',
      ],
    );
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
});

test('cross-provider fallback proceeds through all Groq models after Gemini overloads', async () => {
  const calls = [];
  const candidates = [
    'google/gemini-3.8-flash',
    'google/gemini-4-hydrogen',
    'groq/openai/gpt-oss-120b',
    'groq/qwen/qwen3.8-27b',
    'groq/openai/gpt-oss-20b',
  ];
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    candidates,
    async model => {
      calls.push(model);
      if (model !== 'groq/openai/gpt-oss-20b') throw new ModelProviderError('upstream unavailable', 503);
      return { text: 'Groq recovered the request' };
    },
    () => true,
  );
  assert.deepEqual(calls, [
    'google/gemini-3.5-flash-lite', 'google/gemini-3.5-flash-lite',
    'google/gemini-3.8-flash', 'google/gemini-3.8-flash',
    'google/gemini-4-hydrogen', 'google/gemini-4-hydrogen',
    'groq/openai/gpt-oss-120b', 'groq/openai/gpt-oss-120b',
    'groq/qwen/qwen3.8-27b', 'groq/qwen/qwen3.8-27b',
    'groq/openai/gpt-oss-20b',
  ]);
  assert.equal(result.model, 'groq/openai/gpt-oss-20b');
  assert.equal(result.fallback_used, true);
});

test('Groq fallback candidates require GROQ_API_KEY and preserve the Gemini-first order', () => {
  const oldGemini = process.env.GEMINI_API_KEY;
  const oldGroq = process.env.GROQ_API_KEY;
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  delete process.env.GROQ_API_KEY;
  try {
    assert.deepEqual(
      getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined),
      ['google/gemini-3.8-flash', 'google/gemini-4-hydrogen', 'google/gemini-3.5-flash-lite'],
    );
    process.env.GROQ_API_KEY = 'test-groq-key';
    assert.deepEqual(
      getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined),
      [
        'google/gemini-3.8-flash',
        'google/gemini-4-hydrogen',
        'google/gemini-3.5-flash-lite',
        'groq/openai/gpt-oss-120b',
        'groq/qwen/qwen3.8-27b',
        'groq/openai/gpt-oss-20b',
      ],
    );
  } finally {
    if (oldGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldGemini;
    if (oldGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = oldGroq;
  }
});
