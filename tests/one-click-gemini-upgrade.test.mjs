import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultTextModel, getModelProviderStatus, resolveModel } from '../lib/ai/model-catalog.ts';
import { getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';

test('model registry accepts the active Flash-Lite and Hydrogen models and rejects unverified IDs', () => {
  assert.deepEqual(resolveModel('google/gemini-3.5-flash-lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('gemini-4-hydrogen'), { provider: 'google', model: 'gemini-4-hydrogen' });
  for (const retired of ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro', 'gemini-3.8-flash', 'gemini-helium']) {
    assert.throws(() => resolveModel(retired), /supported model|approved Gemini/i);
  }
  assert.throws(() => resolveModel('openai/gpt-4o-mini'), /approved Gemini|only Gemini/i);
});

test('unsupported configured defaults fall back to Gemini 3.5 Flash-Lite', () => {
  const previous = { model: process.env.LEO_CHAT_MODEL, key: process.env.GEMINI_API_KEY };
  try {
    process.env.GEMINI_API_KEY = 'test-key';
    process.env.LEO_CHAT_MODEL = 'unsupported-provider/model';
    assert.equal(getDefaultTextModel('chat'), 'google/gemini-3.5-flash-lite');
  } finally {
    if (previous.model === undefined) delete process.env.LEO_CHAT_MODEL; else process.env.LEO_CHAT_MODEL = previous.model;
    if (previous.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.key;
  }
});

test('provider status exposes only supported Gemini, xAI and Groq fallback models', () => {
  const status = getModelProviderStatus();
  assert.equal(status.length, 7);
  assert.deepEqual(status.filter(item => item.provider === 'google').map(item => item.model), ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  assert.equal(status.filter(item => item.provider === 'xai').length, 2);
  assert.equal(status.filter(item => item.provider === 'groq').length, 3);
  assert.ok(status.every(item => typeof item.configured === 'boolean'));
  assert.doesNotMatch(JSON.stringify(status), /api.?key|sk-[A-Za-z0-9_-]{12,}/i);
});

test('Gemini secondary and external fallback routing respect the 64k input budget', () => {
  const configured = () => true;
  const belowBudget = getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, undefined, 63_999, 64_000);
  assert.deepEqual(belowBudget.slice(0, 5), [
    'google/gemini-4-hydrogen', 'xai/grok-3', 'xai/grok-3-mini',
    'groq/openai/gpt-oss-120b', 'groq/qwen/qwen3.8-27b',
  ]);
  assert.deepEqual(getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, configured, undefined, undefined, 64_000, 64_000), ['google/gemini-4-hydrogen']);
});
