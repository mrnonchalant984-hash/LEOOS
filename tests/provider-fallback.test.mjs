import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ModelProviderError, resolveModel } from '../lib/ai/model-catalog.ts';
import { generateWithExplicitFallback, getSafeFallbackModels, isRetryableProviderFailure } from '../lib/ai/provider-fallback.ts';

test('retries a transient Gemini 3.5 Flash-Lite failure then falls back to Groq GPT-OSS 120B', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback('google/gemini-3.5-flash-lite', ['groq/openai/gpt-oss-120b'], async model => {
    calls.push(model);
    if (model === 'google/gemini-3.5-flash-lite') throw new ModelProviderError('temporary provider timeout', 504);
    return { text: 'fallback response' };
  }, () => true);
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-120b']);
  assert.equal(result.model, 'groq/openai/gpt-oss-120b');
  assert.equal(result.fallback_used, true);
  assert.equal(result.result.text, 'fallback response');
});

test('Hydrogen coding recovery advances to Gemini chat then Groq after transient Gemini failures', async () => {
  const previousGroq = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-groq-key';
  try {
    const calls = [];
    const candidates = getSafeFallbackModels('google/gemini-4-hydrogen', undefined, false, provider => provider === 'google' || provider === 'groq', 'tools');
    assert.deepEqual(candidates, ['google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b', 'groq/openai/gpt-oss-20b']);
    const outcome = await generateWithExplicitFallback('google/gemini-4-hydrogen', candidates, async model => {
      calls.push(model);
      if (model !== 'groq/openai/gpt-oss-120b') throw new ModelProviderError('temporary upstream failure', 503);
      return { text: 'recovered' };
    }, provider => provider === 'google' || provider === 'groq', { maxFallbackAttempts: candidates.length });
    assert.deepEqual(calls, ['google/gemini-4-hydrogen', 'google/gemini-4-hydrogen', 'google/gemini-3.5-flash-lite', 'google/gemini-3.5-flash-lite', 'groq/openai/gpt-oss-120b']);
    assert.equal(outcome.model, 'groq/openai/gpt-oss-120b');
    assert.equal(outcome.fallback_used, true);
  } finally {
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousGroq;
  }
});

test('xAI Grok is selected after Gemini recovery and before optional Groq models', () => {
  const candidates = getSafeFallbackModels('google/gemini-4-hydrogen', undefined, false, provider => provider === 'google' || provider === 'xai' || provider === 'groq', 'tools');
  assert.deepEqual(candidates, ['google/gemini-3.5-flash-lite', 'xai/grok-4.7', 'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b', 'groq/openai/gpt-oss-20b']);
});

test('does not replay a failed model turn after a tool side effect started', async () => {
  const calls = [];
  let sideEffectStarted = false;
  await assert.rejects(generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    'groq/openai/gpt-oss-120b',
    async model => {
      calls.push(model);
      sideEffectStarted = true;
      throw new ModelProviderError('response failed after tool call', 503);
    },
    () => true,
    { shouldFallbackOnError: () => !sideEffectStarted },
  ), /response failed after tool call/);
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite']);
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

test('Gemini 3.8 Flash is no longer accepted by the text-model registry', () => {
  assert.throws(() => resolveModel('gemini-3.8-flash'), /approved Gemini|Choose a supported model/i);
  assert.equal(resolveModel('gemini-3.5-flash-lite').model, 'gemini-3.5-flash-lite');
});

test('selects configured Groq fallbacks after the verified free-tier Gemini default', () => {
  const previous = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-groq-key';
  try {
    assert.deepEqual(
      getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, () => true),
      ['groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b', 'groq/openai/gpt-oss-20b'],
    );
    assert.equal(
      getSafeFallbackModel('google/gemini-3.5-flash-lite', undefined, false, () => true),
      'groq/openai/gpt-oss-120b',
    );
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
});

test('does not advertise Groq fallbacks when GROQ_API_KEY is absent', () => {
  const previous = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined), []);
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
});
