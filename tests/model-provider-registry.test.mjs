import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultTextModel, getModelProviderStatus, resolveModel } from '../lib/ai/model-catalog.ts';
import { isGoogleProviderFallbackEligible, sanitizeGeminiFunctionSchema } from '../lib/ai/provider-registry.ts';

test('Gemini transient errors are eligible for fallback while auth and invalid requests are not', () => {
  for (const status of [408, 429, 500, 503, 504]) assert.equal(isGoogleProviderFallbackEligible('google', status), true);
  for (const status of [400, 401, 403, 404]) assert.equal(isGoogleProviderFallbackEligible('google', status), false);
  assert.equal(isGoogleProviderFallbackEligible('groq', 400), false);
});

test('Gemini function schemas are sanitized recursively for supported tool calls', () => {
  const schema = sanitizeGeminiFunctionSchema({
    $schema: 'draft', title: 'root', additionalProperties: false, type: 'object',
    properties: { amount: { type: 'number', minimum: 0 }, tags: { type: 'array', items: { type: ['string', 'null'] } } },
    required: ['amount', 'missing'],
  });
  assert.deepEqual(schema.properties.amount, { type: 'number' });
  assert.deepEqual(schema.properties.tags, { type: 'array', items: { type: 'string', nullable: true } });
  assert.deepEqual(schema.required, ['amount']);
  assert.equal('$schema' in schema, false);
  assert.equal('title' in schema, false);
});

test('Bram speed modes resolve to the approved free-tier Gemini model IDs', () => {
  assert.deepEqual(resolveModel('bram_lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('bram_fast'), { provider: 'google', model: 'gemini-3.8-flash' });
  assert.deepEqual(resolveModel('bram_pro'), { provider: 'google', model: 'gemini-4-hydrogen' });
  assert.deepEqual(resolveModel('google/gemini-3.8-flash'), { provider: 'google', model: 'gemini-3.8-flash' });
  assert.deepEqual(resolveModel('gemini-hydrogen'), { provider: 'google', model: 'gemini-hydrogen' });
  assert.deepEqual(resolveModel('openai/gpt-oss-120b'), { provider: 'groq', model: 'openai/gpt-oss-120b' });
  for (const retired of ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-neon', 'gemini-carbon']) {
    assert.throws(() => resolveModel(retired), /supported model|approved Gemini/i);
  }
});

test('model catalogue contains the three approved Gemini models and approved Groq entries', () => {
  const models = getModelProviderStatus();
  assert.deepEqual(models.filter(model => model.provider === 'google').map(model => model.model), [
    'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-hydrogen',
  ]);
  assert.equal(models.filter(model => model.provider === 'groq').length, 3);
  assert.equal(new Set(models.map(model => model.model)).size, 6);
  assert.ok(models.every(model => typeof model.configured === 'boolean'));
  assert.doesNotMatch(JSON.stringify(models), /api.?key|sk-[A-Za-z0-9_-]{12,}/i);
});

test('default chat and research model is Gemini 2.5 Flash; invalid overrides are ignored', () => {
  const previous = { key: process.env.GEMINI_API_KEY, chat: process.env.LEO_CHAT_MODEL };
  try {
    process.env.GEMINI_API_KEY = 'test-key';
    delete process.env.LEO_CHAT_MODEL;
    assert.equal(getDefaultTextModel(), 'google/gemini-3.8-flash');
    assert.equal(getDefaultTextModel('reasoning'), 'google/gemini-hydrogen');
    process.env.LEO_CHAT_MODEL = 'google/gemini-3.5-flash-lite';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash-lite');
    process.env.LEO_CHAT_MODEL = 'retired-gemini-model';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.8-flash');
  } finally {
    if (previous.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.key;
    if (previous.chat === undefined) delete process.env.LEO_CHAT_MODEL; else process.env.LEO_CHAT_MODEL = previous.chat;
  }
});
