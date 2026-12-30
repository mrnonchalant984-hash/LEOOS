import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultTextModel, getModelProviderStatus, resolveModel } from '../lib/ai/model-catalog.ts';
import { getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';

test('model registry accepts active Gemini 2.5 models and rejects retired identifiers', () => {
  assert.deepEqual(resolveModel('google/gemini-2.5-flash'), { provider: 'google', model: 'gemini-2.5-flash' });
  assert.deepEqual(resolveModel('gemini-2.5-flash-lite'), { provider: 'google', model: 'gemini-2.5-flash-lite' });
  assert.deepEqual(resolveModel('gemini-2.5-pro'), { provider: 'google', model: 'gemini-2.5-pro' });
  for (const retired of ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-helium', 'gemini-4-hydrogen']) assert.throws(() => resolveModel(retired), /supported model|approved Gemini/i);
  assert.throws(() => resolveModel('openai/gpt-4o-mini'), /approved Gemini|only Gemini/i);
});

test('unsupported configured defaults fall back to Gemini 2.5 Flash', () => {
  const previous = { model: process.env.LEO_CHAT_MODEL, key: process.env.GEMINI_API_KEY };
  try {
    process.env.GEMINI_API_KEY = 'test-key';
    process.env.LEO_CHAT_MODEL = 'unsupported-provider/model';
    assert.equal(getDefaultTextModel('chat'), 'google/gemini-2.5-flash');
  } finally {
    if (previous.model === undefined) delete process.env.LEO_CHAT_MODEL; else process.env.LEO_CHAT_MODEL = previous.model;
    if (previous.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.key;
  }
});

test('provider status exposes only the three supported Gemini models and approved Groq fallbacks', () => {
  const status = getModelProviderStatus();
  assert.equal(status.length, 6);
  assert.deepEqual(status.filter(item => item.provider === 'google').map(item => item.model), ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro']);
  assert.ok(status.every(item => typeof item.configured === 'boolean'));
  assert.doesNotMatch(JSON.stringify(status), /api.?key|sk-[A-Za-z0-9_-]{12,}/i);
});

test('Gemini secondary and Groq fallback routing respect the 16k input budget', () => {
  const configured = () => true;
  assert.deepEqual(getSafeFallbackModels('google/gemini-2.5-flash', undefined, false, configured, undefined, 'qwen/qwen3-32b', 63_999, 64_000), ['google/gemini-2.5-flash-lite', 'groq/qwen/qwen3-32b']);
  assert.deepEqual(getSafeFallbackModels('google/gemini-2.5-flash', undefined, false, configured, undefined, 'qwen/qwen3-32b', 64_000, 64_000), ['google/gemini-2.5-flash-lite']);
});
