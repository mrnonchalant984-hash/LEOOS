import test from 'node:test';
import assert from 'node:assert/strict';
import { getAutoChatModel, getAutoCodingModel, getDefaultTextModel, getModelProviderStatus, recordModelHealth, resolveModel } from '../lib/ai/model-catalog.ts';
import { isGoogleProviderFallbackEligible, sanitizeGeminiFunctionSchema } from '../lib/ai/provider-registry.ts';

test('Gemini transient errors are eligible for fallback while auth and invalid requests are not', () => {
  for (const status of [408, 429, 500, 503, 504]) assert.equal(isGoogleProviderFallbackEligible('google', status), true);
  for (const status of [400, 401, 403, 404]) assert.equal(isGoogleProviderFallbackEligible('google', status), false);
  assert.equal(isGoogleProviderFallbackEligible('google', 400, 'prompt exceeds the context window'), true);
  assert.equal(isGoogleProviderFallbackEligible('google', 400, 'Fallback tool definitions exceed the reserved provider context budget.'), true);
  assert.equal(isGoogleProviderFallbackEligible('google', 404, 'models/gemini-test not found for API version'), true);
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
  assert.deepEqual(resolveModel('google/gemini-3.5-flash-lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('gemini-4-hydrogen'), { provider: 'google', model: 'gemini-4-hydrogen' });
  assert.deepEqual(resolveModel('openai/gpt-oss-120b'), { provider: 'groq', model: 'openai/gpt-oss-120b' });
  for (const retired of ['retired-gemini-model', 'unknown-gemini-model']) {
    assert.throws(() => resolveModel(retired), /supported model|approved Gemini/i);
  }
});

test('model catalogue contains approved Gemini, xAI and Groq entries', () => {
  const models = getModelProviderStatus();
  assert.deepEqual(models.filter(model => model.provider === 'google').map(model => model.model), [
    'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen',
  ]);
  assert.equal(models.filter(model => model.provider === 'groq').length, 3);
  assert.equal(models.filter(model => model.provider === 'xai').length, 2);
  assert.equal(new Set(models.map(model => model.model)).size, 8);
  assert.ok(models.every(model => typeof model.configured === 'boolean'));
  assert.doesNotMatch(JSON.stringify(models), /api.?key|sk-[A-Za-z0-9_-]{12,}/i);
});


test('Auto routes around recently unavailable Gemini models without selecting Hydrogen', () => {
  const previous = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = 'test-key';
    recordModelHealth('google/gemini-3.5-flash-lite', false, 429);
    assert.equal(getAutoChatModel(), 'google/gemini-3.8-flash');
    recordModelHealth('google/gemini-3.5-flash-lite', true);
    recordModelHealth('google/gemini-3.8-flash', false, 503);
    assert.equal(getAutoCodingModel(), 'google/gemini-3.5-flash-lite');
  } finally {
    recordModelHealth('google/gemini-3.5-flash-lite', true);
    recordModelHealth('google/gemini-3.8-flash', true);
    if (previous === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous;
  }
});

test('default chat and research model is Gemini 3.5 Flash-Lite; invalid overrides are ignored', () => {
  const previous = { key: process.env.GEMINI_API_KEY, chat: process.env.LEO_CHAT_MODEL };
  try {
    process.env.GEMINI_API_KEY = 'test-key';
    delete process.env.LEO_CHAT_MODEL;
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash-lite');
    assert.equal(getDefaultTextModel('reasoning'), 'google/gemini-4-hydrogen');
    process.env.LEO_CHAT_MODEL = 'google/gemini-3.5-flash-lite';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash-lite');
    process.env.LEO_CHAT_MODEL = 'retired-gemini-model';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash-lite');
  } finally {
    if (previous.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.key;
    if (previous.chat === undefined) delete process.env.LEO_CHAT_MODEL; else process.env.LEO_CHAT_MODEL = previous.chat;
  }
});

import { getGeminiSamplingConfig, toolArguments, compactToolResultForModel } from '../lib/ai/provider-registry.ts';

test('Gemini Hydrogen omits unsupported sampling parameters while Flash-Lite retains temperature', () => {
  assert.deepEqual(getGeminiSamplingConfig('gemini-4-hydrogen', 0.7), {});
  assert.deepEqual(getGeminiSamplingConfig('gemini-4-hydrogen-preview', 0.7), {});
  assert.deepEqual(getGeminiSamplingConfig('gemini-3.5-flash-lite', 0.7), { temperature: 0.7 });
});

test('workspace tool arguments larger than 16 KB remain valid up to the 512 KB safety ceiling', () => {
  const largeFiles = { files: [{ path: 'app/page.tsx', content: 'x'.repeat(40_000) }, { path: 'app/styles.css', content: 'y'.repeat(40_000) }] };
  assert.ok(Buffer.byteLength(JSON.stringify(largeFiles), 'utf8') > 16 * 1024);
  assert.deepEqual(toolArguments(largeFiles), largeFiles);
  assert.equal(toolArguments({ files: [{ path: 'app/page.tsx', content: 'x'.repeat(540_000) }] }), null);
});

test('oversized tool output compaction retains all persistence verification fields', () => {
  const payload = {
    success: true, persisted: true, readback_verified: true,
    projectId: '7c9f8a32-1b4d-4e2a-9f8c-1234567890ab',
    files_saved: 2, verified_files: ['app/page.tsx', 'app/globals.css'],
    verified_path: 'app/page.tsx', revision: 9, deployment_url: 'https://preview.example',
    error: null, code: 'OK', details: 'x'.repeat(30_000),
  };
  const compacted = JSON.parse(compactToolResultForModel(JSON.stringify(payload), 2_000));
  for (const key of ['success', 'persisted', 'readback_verified', 'projectId', 'files_saved', 'verified_files', 'verified_path', 'revision', 'deployment_url', 'error', 'code']) {
    assert.deepEqual(compacted[key], payload[key]);
  }
  assert.equal(compacted.truncated, true);
});

test('tool-enabled platform spend reserves the full bounded tool-turn budget', async () => {
  const registry = await (await import('node:fs/promises')).readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.match(registry, /request\.maxToolTurns \|\| 12/);
  assert.doesNotMatch(registry, /request\.maxToolTurns \|\| 5/);
});

import { routeBramRequest } from '../lib/bram/routing.ts';

test('automatic task routing sends ordinary explanations to Flash-Lite and coding work to Gemini 3.8 Flash', () => {
  const previous = { key: process.env.GEMINI_API_KEY, coding: process.env.GEMINI_CODING_MODEL, legacyCoding: process.env.LEO_CODING_MODEL };
  try {
    process.env.GEMINI_API_KEY = 'test-key';
    delete process.env.GEMINI_CODING_MODEL;
    delete process.env.LEO_CODING_MODEL;
    assert.equal(routeBramRequest('Explain how database indexes work.').model, 'google/gemini-3.5-flash-lite');
    assert.equal(routeBramRequest('Build a complete multi-file website.').model, 'google/gemini-3.8-flash');
    assert.equal(routeBramRequest('Research the market and build a landing page.').model, 'google/gemini-3.8-flash');
    assert.equal(routeBramRequest('Design a scalable system architecture without writing code.').model, 'google/gemini-4-hydrogen');
    assert.equal(routeBramRequest('Design a scalable system architecture and generate the files.').model, 'google/gemini-3.8-flash');
    process.env.GEMINI_CODING_MODEL = 'gemini-4-hydrogen';
    assert.equal(getDefaultTextModel('coding'), 'google/gemini-4-hydrogen');
    assert.equal(getAutoCodingModel(), 'google/gemini-3.8-flash');
    assert.equal(routeBramRequest('Build a complete multi-file website.').model, 'google/gemini-3.8-flash');
  } finally {
    if (previous.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.key;
    if (previous.coding === undefined) delete process.env.GEMINI_CODING_MODEL; else process.env.GEMINI_CODING_MODEL = previous.coding;
    if (previous.legacyCoding === undefined) delete process.env.LEO_CODING_MODEL; else process.env.LEO_CODING_MODEL = previous.legacyCoding;
  }
});

test('the shared Gemini SDK client default timeout is at least 60 seconds', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../lib/ai/gemini-client.ts', import.meta.url), 'utf8');
  assert.match(source, /timeout = 60_000/);
});
