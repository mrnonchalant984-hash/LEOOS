import test from 'node:test';
import assert from 'node:assert/strict';
import { getSafeFallbackModel } from '../lib/ai/provider-fallback.ts';
import {
  getDefaultTextModel,
  getModelProviderStatus,
  resolveModel,
} from '../lib/ai/model-catalog.ts';
import { getExternalModelBuilderAvailability } from '../lib/builders/providers.ts';
import { generateText, generateTextWithTools, isGoogleProviderFallbackEligible, sanitizeGeminiFunctionSchema } from '../lib/ai/provider-registry.ts';

test('Gemini INVALID_ARGUMENT HTTP 400 is not eligible for model fallback', () => {
  assert.equal(isGoogleProviderFallbackEligible('google', 400), false);
  assert.equal(isGoogleProviderFallbackEligible('google', 401), false);
  assert.equal(isGoogleProviderFallbackEligible('google', 403), false);
  assert.equal(isGoogleProviderFallbackEligible('google', 408), true);
  assert.equal(isGoogleProviderFallbackEligible('google', 429), true);
  assert.equal(isGoogleProviderFallbackEligible('google', 503), true);
  assert.equal(isGoogleProviderFallbackEligible('groq', 400), false);
});

test('Gemini function schemas strip unsupported keywords and normalize nullable unions recursively', () => {
  const schema = sanitizeGeminiFunctionSchema({
    $schema: 'draft', $id: 'x', $ref: '#/defs/x', $defs: {}, definitions: {},
    additionalProperties: false, default: {}, examples: [], title: 'root', const: 'x',
    patternProperties: {}, minLength: 1, maxLength: 9, minimum: 0, maximum: 9,
    minItems: 1, maxItems: 9, uniqueItems: true, pattern: '^x

test('provider registry accepts approved Gemini and Groq fallback models and rejects unknown providers', () => {
  assert.deepEqual(resolveModel('google/gemini-3.5-flash'), { provider: 'google', model: 'gemini-3.5-flash' });
  assert.deepEqual(resolveModel('gemini-3.5-flash'), { provider: 'google', model: 'gemini-3.5-flash' });
  assert.deepEqual(resolveModel('gemini-3.5-flash-lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('google/gemini-3.8-flash'), { provider: 'google', model: 'gemini-3.8-flash' });
  assert.throws(() => resolveModel('gemini-3.1-flash-lite'), /free-tier/i);
  assert.deepEqual(resolveModel('openai/gpt-oss-120b'), { provider: 'groq', model: 'openai/gpt-oss-120b' });
  assert.deepEqual(resolveModel('qwen/qwen3-32b'), { provider: 'groq', model: 'qwen/qwen3-32b' });
  assert.deepEqual(resolveModel('openai/gpt-oss-20b'), { provider: 'groq', model: 'openai/gpt-oss-20b' });
  assert.throws(() => resolveModel('openai/gpt-4o-mini'), /approved|registry/i);
  assert.throws(() => resolveModel('anthropic/claude-3-5-haiku-latest'), /approved Gemini|only Gemini/i);
  assert.throws(() => resolveModel('local/qwen-local'), /approved Gemini|only Gemini/i);
  assert.throws(() => resolveModel('gemini-2.0-flash'), /supported model/i);
});

test('model catalogue lists Gemini primaries followed by the three Groq fallback models', () => {
  const models = getModelProviderStatus();
  assert.deepEqual(models.map(({ model }) => model), [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-helium',
    'gemini-4-neon',
    'gemini-4-carbon',
    'openai/gpt-oss-120b',
    'qwen/qwen3-32b',
    'openai/gpt-oss-20b',
  ]);
  assert.deepEqual(models.map(({ name }) => name), [
    'Gemini 3.5 Flash-Lite (Free tier)',
    'Gemini 3.5 Flash (Free tier)',
    'Gemini 3.8 Flash (Free tier)',
    'Gemini 4 Hydrogen (Free tier)',
    'Gemini Helium (Free tier)',
    'Gemini 4 Neon (Paid tier)',
    'Gemini 4 Carbon (Paid tier)',
    'Groq GPT-OSS 120B (secondary fallback)',
    'Groq Qwen 3 32B (secondary fallback)',
    'Groq GPT-OSS 20B (lightweight fallback)',
  ]);
  assert.equal(new Set(models.map(({ model }) => model)).size, 10);
  assert.deepEqual(models.map(({ tier }) => tier), ['free', 'free', 'free', 'free', 'free', 'paid', 'paid', 'fallback', 'fallback', 'fallback']);
  for (const model of models) {
    assert.deepEqual(resolveModel(model.id), { provider: model.provider, model: model.model });
    assert.ok(model.capabilities.includes('text'));
  }
});

test('model registry rejects unknown and malformed caller-selected models', () => {
  assert.throws(() => resolveModel('not-a-model'), /supported model/i);
  assert.throws(() => resolveModel('openai/'), /supported model|approved Gemini|only Gemini/i);
  assert.throws(() => resolveModel('anthropic/model with spaces'), /supported model|approved Gemini|only Gemini/i);
});

test('unsupported configured default falls back to the single Gemini default when configured', () => {
  const previous = process.env.LEO_CHAT_MODEL;
  const previousGemini = process.env.GEMINI_API_KEY;
  try {
    process.env.LEO_CHAT_MODEL = 'provider-model-that-is-not-registered';
    process.env.GEMINI_API_KEY = 'test-key';
    assert.equal(getDefaultTextModel('chat'), 'google/gemini-3.5-flash');
  } finally {
    if (previous === undefined) delete process.env.LEO_CHAT_MODEL;
    else process.env.LEO_CHAT_MODEL = previous;
    if (previousGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGemini;
  }
});

test('provider status advertises the Gemini and Groq catalog without returning configured secrets', () => {
  const status = getModelProviderStatus();
  assert.equal(status.length, 10);
  assert.deepEqual(status.map(({ provider }) => provider), ['google', 'google', 'google', 'google', 'google', 'google', 'google', 'groq', 'groq', 'groq']);
  assert.ok(status.every(({ configured }) => typeof configured === 'boolean'));
  assert.doesNotMatch(JSON.stringify(status), /sk-[A-Za-z0-9_-]{12,}|api.?key/i);
});

test('model defaults ignore local and alternative-provider configuration', () => {
  const names = ['LEO_LOCAL_MODEL_URL', 'LEO_LOCAL_MODEL_NAME', 'LEO_CHAT_MODEL', 'GEMINI_API_KEY'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    process.env.LEO_LOCAL_MODEL_URL = 'http://127.0.0.1:11434/v1';
    process.env.LEO_LOCAL_MODEL_NAME = 'qwen-local';
    process.env.GEMINI_API_KEY = 'test-key';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash');
    process.env.LEO_CHAT_MODEL = 'google/gemini-3.5-flash-lite';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash-lite');
    process.env.LEO_CHAT_MODEL = 'openai/gpt-4o-mini';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash');
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test('external-model deployments require GitHub and Vercel but not a LeonardX AI key', () => {
  assert.deepEqual(
    getExternalModelBuilderAvailability('website', { GITHUB_TOKEN: 'configured', VERCEL_TOKEN: 'configured' }),
    {
      id: 'vercel-nextjs',
      label: 'Next.js on GitHub and Vercel',
      requiredEnvironment: ['GITHUB_TOKEN', 'VERCEL_TOKEN'],
      status: 'ready',
    },
  );
  const missing = getExternalModelBuilderAvailability('website', { GITHUB_TOKEN: 'configured' });
  assert.equal(missing.status, 'not_configured');
  assert.deepEqual(missing.requiredEnvironment, ['GITHUB_TOKEN', 'VERCEL_TOKEN']);
});


test('invalid explicit fallback configuration safely uses configured Gemini for OpenAI chat', () => {
  const configured = provider => provider === 'google' || provider === 'openai';
  assert.equal(
    getSafeFallbackModel('google/gemini-3.5-flash', 'unsupported/fallback-model', false, configured),
    'google/gemini-3.5-flash-lite',
  );
});

test('valid explicit fallback is normalized and requires a configured provider', () => {
  const configured = provider => provider === 'google';
  assert.equal(
    getSafeFallbackModel('google/gemini-3.5-flash', 'gemini-3.5-flash-lite', false, configured),
    'google/gemini-3.5-flash-lite',
  );
  assert.equal(
    getSafeFallbackModel('google/gemini-3.5-flash', 'anthropic/claude-3-5-haiku-latest', false, configured),
    'google/gemini-3.5-flash-lite',
  );
});

test('Groq fallback remains disabled unless its server key is configured', () => {
  const configured = provider => provider === 'google';
  assert.equal(getSafeFallbackModel('google/gemini-3.5-flash', 'bad/model', true, configured), 'google/gemini-3.5-flash-lite');
  assert.equal(getSafeFallbackModel('google/gemini-3.5-flash-lite', 'bad/model', false, configured), 'google/gemini-3.8-flash');
  assert.equal(getSafeFallbackModel('google/gemini-3.5-flash', undefined, false, configured), 'google/gemini-3.5-flash-lite');
});

test('OpenAI credentials alone do not enable a model provider', () => {
  const names = ['LEO_LOCAL_MODEL_URL', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'LEO_CHAT_MODEL', 'LEO_REASONING_MODEL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const previousOpenAi = process.env.OPENAI_API_KEY;
  try {
    for (const name of names) delete process.env[name];
    process.env.OPENAI_API_KEY = 'configured';
    assert.throws(() => getDefaultTextModel(), /Gemini is not configured/i);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
    if (previousOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAi;
  }
});

test('whitespace-only Google credentials are treated as unconfigured', () => {
  const oldGeminiKey = process.env.GEMINI_API_KEY;
  const oldGoogleKey = process.env.GOOGLE_API_KEY;
  try {
    process.env.GEMINI_API_KEY = '  ';
    process.env.GOOGLE_API_KEY = '\t';
    assert.equal(getModelProviderStatus().find(item => item.provider === 'google')?.configured, false);
  } finally {
    if (oldGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldGeminiKey;
    if (oldGoogleKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = oldGoogleKey;
  }
});

test('central execution registry contains no direct alternative-provider SDK path', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from ['"]openai['"]|from ['"]@anthropic-ai\/sdk['"]|getOpenAI\(|getTextOpenAI\(/);
  assert.doesNotMatch(source, /client\.chat\.completions|client\.responses\.create|client\.messages\.create/);
  assert.match(source, /https:\/\/api\.groq\.com\/openai\/v1\/chat\/completions/);
  assert.match(source, /Only Gemini model execution is enabled/);
  const legacyAdapter = await readFile(new URL('../lib/leo-system-prompt.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(legacyAdapter, /from ['\"]openai['\"]|new OpenAI|chat\.completions|responses\.create/);
});

test('legacy local models fail closed and realtime voice uses the shared server-side chat route', async () => {
  const { readFile } = await import('node:fs/promises');
  const localRoute = await readFile(new URL('../app/api/offline/chat/route.ts', import.meta.url), 'utf8');
  const realtimeRoute = await readFile(new URL('../app/api/realtime/session/route.ts', import.meta.url), 'utf8');
  const meetingRealtimeRoute = await readFile(new URL('../app/api/meetings/[id]/realtime-session/route.ts', import.meta.url), 'utf8');
  assert.match(localRoute, /LOCAL_MODEL_DISABLED/);
  assert.doesNotMatch(localRoute, /createTextResponse|LEO_LOCAL_MODEL_URL/);
  assert.match(realtimeRoute, /gemini_turn_based/);
  assert.match(realtimeRoute, /enforceUserRateLimit/);
  assert.match(realtimeRoute, /shared-leo-chat/);
  assert.doesNotMatch(realtimeRoute, /authTokens\.create|liveConnectConstraints|gemini_live/);
  assert.doesNotMatch(realtimeRoute, /getOpenAI|clientSecrets\.create|api\.openai\.com/);
  assert.match(meetingRealtimeRoute, /GEMINI_AUDIO_WORKFLOW_NOT_VERIFIED/);
  assert.doesNotMatch(meetingRealtimeRoute, /getOpenAI|clientSecrets\.create|api\.openai\.com/);
});

test('Groq text adapter sends the exact base model ID to the official API endpoint', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedInit;
  process.env.GROQ_API_KEY = 'test-groq-key';
  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(JSON.stringify({
      choices: [{ message: { role: 'assistant', content: 'Groq response' } }],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await generateText({
      model: 'groq/openai/gpt-oss-120b',
      messages: [
        { role: 'system', content: 'Be precise.' },
        { role: 'user', content: 'Test the fallback.' },
      ],
    });
    assert.equal(capturedUrl, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(capturedInit.headers.Authorization, 'Bearer test-groq-key');
    const body = JSON.parse(capturedInit.body);
    assert.equal(body.model, 'openai/gpt-oss-120b');
    assert.deepEqual(body.messages.map(message => message.role), ['system', 'user']);
    assert.equal(result.provider, 'groq');
    assert.equal(result.model, 'openai/gpt-oss-120b');
    assert.equal(result.text, 'Groq response');
    assert.deepEqual(result.usage, { inputTokens: 11, outputTokens: 7, totalTokens: 18, cachedInputTokens: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousKey;
  }
});

test('Groq tool adapter executes approved tool calls and returns a synthesized answer', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const originalFetch = globalThis.fetch;
  const requestBodies = [];
  const responses = [
    {
      choices: [{ message: { role: 'assistant', content: null, tool_calls: [
        { id: 'call_1', function: { name: 'lookup_record', arguments: '{"recordId":"r-1"}' } },
      ] } }],
      usage: { prompt_tokens: 8, completion_tokens: 4 },
    },
    {
      choices: [{ message: { role: 'assistant', content: 'The record is available.' } }],
      usage: { prompt_tokens: 10, completion_tokens: 6 },
    },
  ];
  process.env.GROQ_API_KEY = 'test-groq-key';
  globalThis.fetch = async (_url, init) => {
    requestBodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify(responses.shift()), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await generateTextWithTools({
      model: 'groq/qwen/qwen3-32b',
      messages: [{ role: 'user', content: 'Look up record r-1.' }],
      tools: [{ name: 'lookup_record', description: 'Read a record.', inputSchema: { type: 'object', properties: { recordId: { type: 'string' } }, required: ['recordId'] } }],
      executeTool: async (name, args) => ({ text: `${name}:${String(args.recordId)}` }),
      maxToolTurns: 2,
    });
    assert.equal(result.provider, 'groq');
    assert.equal(result.model, 'qwen/qwen3-32b');
    assert.equal(result.text, 'The record is available.');
    assert.deepEqual(result.toolCalls, [{ name: 'lookup_record', success: true }]);
    assert.equal(requestBodies.length, 2);
    assert.equal(requestBodies[0].model, 'qwen/qwen3-32b');
    assert.ok(requestBodies[0].tools.some(tool => tool.function.name === 'lookup_record'));
    assert.ok(requestBodies[1].messages.some(message => message.role === 'tool' && message.tool_call_id === 'call_1'));
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousKey;
  }
});
, format: 'date-time',
    type: 'object', properties: {
      files: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
        path: { type: ['string', 'null'], default: 'index.html', format: 'date-time' },
      }, required: ['path', 'missing'] } },
      choice: { anyOf: [{ type: 'null' }, { oneOf: [{ type: 'string' }, { type: 'number' }] }] },
    }, required: ['files'],
  });
  for (const key of ['$schema', '$id', '$ref', '$defs', 'definitions', 'additionalProperties', 'default', 'examples', 'title', 'const', 'patternProperties', 'minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems', 'uniqueItems', 'pattern', 'format']) {
    assert.equal(key in schema, false, key);
  }
  const path = schema.properties.files.items.properties.path;
  assert.equal(path.type, 'string');
  assert.equal(path.nullable, true);
  assert.equal('default' in path, false);
  assert.equal('format' in path, false);
  assert.deepEqual(schema.properties.files.items.required, ['path']);
  assert.equal(schema.properties.choice.type, 'string');
  assert.equal(schema.properties.choice.nullable, true);
});

test('Gemini function schemas convert open-ended and empty objects into key/value entries', () => {
  const map = sanitizeGeminiFunctionSchema({ type: 'object', additionalProperties: { type: 'number', minimum: 0 } });
  assert.equal(map.type, 'array');
  assert.equal(map.items.properties.key.type, 'string');
  assert.equal(map.items.properties.value.type, 'number');
  assert.deepEqual(map.items.required, ['key', 'value']);

  const empty = sanitizeGeminiFunctionSchema({ type: 'object', properties: {} });
  assert.equal(empty.type, 'array');
  assert.deepEqual(Object.keys(empty.items.properties), ['key', 'value']);
});

test('provider registry accepts approved Gemini and Groq fallback models and rejects unknown providers', () => {
  assert.deepEqual(resolveModel('google/gemini-3.5-flash'), { provider: 'google', model: 'gemini-3.5-flash' });
  assert.deepEqual(resolveModel('gemini-3.5-flash'), { provider: 'google', model: 'gemini-3.5-flash' });
  assert.deepEqual(resolveModel('gemini-3.5-flash-lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('google/gemini-3.8-flash'), { provider: 'google', model: 'gemini-3.8-flash' });
  assert.throws(() => resolveModel('gemini-3.1-flash-lite'), /free-tier/i);
  assert.deepEqual(resolveModel('openai/gpt-oss-120b'), { provider: 'groq', model: 'openai/gpt-oss-120b' });
  assert.deepEqual(resolveModel('qwen/qwen3-32b'), { provider: 'groq', model: 'qwen/qwen3-32b' });
  assert.deepEqual(resolveModel('openai/gpt-oss-20b'), { provider: 'groq', model: 'openai/gpt-oss-20b' });
  assert.throws(() => resolveModel('openai/gpt-4o-mini'), /approved|registry/i);
  assert.throws(() => resolveModel('anthropic/claude-3-5-haiku-latest'), /approved Gemini|only Gemini/i);
  assert.throws(() => resolveModel('local/qwen-local'), /approved Gemini|only Gemini/i);
  assert.throws(() => resolveModel('gemini-2.0-flash'), /supported model/i);
});

test('model catalogue lists Gemini primaries followed by the three Groq fallback models', () => {
  const models = getModelProviderStatus();
  assert.deepEqual(models.map(({ model }) => model), [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-helium',
    'gemini-4-neon',
    'gemini-4-carbon',
    'openai/gpt-oss-120b',
    'qwen/qwen3-32b',
    'openai/gpt-oss-20b',
  ]);
  assert.deepEqual(models.map(({ name }) => name), [
    'Gemini 3.5 Flash-Lite (Free tier)',
    'Gemini 3.5 Flash (Free tier)',
    'Gemini 3.8 Flash (Free tier)',
    'Gemini 4 Hydrogen (Free tier)',
    'Gemini Helium (Free tier)',
    'Gemini 4 Neon (Paid tier)',
    'Gemini 4 Carbon (Paid tier)',
    'Groq GPT-OSS 120B (secondary fallback)',
    'Groq Qwen 3 32B (secondary fallback)',
    'Groq GPT-OSS 20B (lightweight fallback)',
  ]);
  assert.equal(new Set(models.map(({ model }) => model)).size, 10);
  assert.deepEqual(models.map(({ tier }) => tier), ['free', 'free', 'free', 'free', 'free', 'paid', 'paid', 'fallback', 'fallback', 'fallback']);
  for (const model of models) {
    assert.deepEqual(resolveModel(model.id), { provider: model.provider, model: model.model });
    assert.ok(model.capabilities.includes('text'));
  }
});

test('model registry rejects unknown and malformed caller-selected models', () => {
  assert.throws(() => resolveModel('not-a-model'), /supported model/i);
  assert.throws(() => resolveModel('openai/'), /supported model|approved Gemini|only Gemini/i);
  assert.throws(() => resolveModel('anthropic/model with spaces'), /supported model|approved Gemini|only Gemini/i);
});

test('unsupported configured default falls back to the single Gemini default when configured', () => {
  const previous = process.env.LEO_CHAT_MODEL;
  const previousGemini = process.env.GEMINI_API_KEY;
  try {
    process.env.LEO_CHAT_MODEL = 'provider-model-that-is-not-registered';
    process.env.GEMINI_API_KEY = 'test-key';
    assert.equal(getDefaultTextModel('chat'), 'google/gemini-3.5-flash');
  } finally {
    if (previous === undefined) delete process.env.LEO_CHAT_MODEL;
    else process.env.LEO_CHAT_MODEL = previous;
    if (previousGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGemini;
  }
});

test('provider status advertises the Gemini and Groq catalog without returning configured secrets', () => {
  const status = getModelProviderStatus();
  assert.equal(status.length, 10);
  assert.deepEqual(status.map(({ provider }) => provider), ['google', 'google', 'google', 'google', 'google', 'google', 'google', 'groq', 'groq', 'groq']);
  assert.ok(status.every(({ configured }) => typeof configured === 'boolean'));
  assert.doesNotMatch(JSON.stringify(status), /sk-[A-Za-z0-9_-]{12,}|api.?key/i);
});

test('model defaults ignore local and alternative-provider configuration', () => {
  const names = ['LEO_LOCAL_MODEL_URL', 'LEO_LOCAL_MODEL_NAME', 'LEO_CHAT_MODEL', 'GEMINI_API_KEY'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    process.env.LEO_LOCAL_MODEL_URL = 'http://127.0.0.1:11434/v1';
    process.env.LEO_LOCAL_MODEL_NAME = 'qwen-local';
    process.env.GEMINI_API_KEY = 'test-key';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash');
    process.env.LEO_CHAT_MODEL = 'google/gemini-3.5-flash-lite';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash-lite');
    process.env.LEO_CHAT_MODEL = 'openai/gpt-4o-mini';
    assert.equal(getDefaultTextModel(), 'google/gemini-3.5-flash');
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test('external-model deployments require GitHub and Vercel but not a LeonardX AI key', () => {
  assert.deepEqual(
    getExternalModelBuilderAvailability('website', { GITHUB_TOKEN: 'configured', VERCEL_TOKEN: 'configured' }),
    {
      id: 'vercel-nextjs',
      label: 'Next.js on GitHub and Vercel',
      requiredEnvironment: ['GITHUB_TOKEN', 'VERCEL_TOKEN'],
      status: 'ready',
    },
  );
  const missing = getExternalModelBuilderAvailability('website', { GITHUB_TOKEN: 'configured' });
  assert.equal(missing.status, 'not_configured');
  assert.deepEqual(missing.requiredEnvironment, ['GITHUB_TOKEN', 'VERCEL_TOKEN']);
});


test('invalid explicit fallback configuration safely uses configured Gemini for OpenAI chat', () => {
  const configured = provider => provider === 'google' || provider === 'openai';
  assert.equal(
    getSafeFallbackModel('google/gemini-3.5-flash', 'unsupported/fallback-model', false, configured),
    'google/gemini-3.5-flash-lite',
  );
});

test('valid explicit fallback is normalized and requires a configured provider', () => {
  const configured = provider => provider === 'google';
  assert.equal(
    getSafeFallbackModel('google/gemini-3.5-flash', 'gemini-3.5-flash-lite', false, configured),
    'google/gemini-3.5-flash-lite',
  );
  assert.equal(
    getSafeFallbackModel('google/gemini-3.5-flash', 'anthropic/claude-3-5-haiku-latest', false, configured),
    'google/gemini-3.5-flash-lite',
  );
});

test('Groq fallback remains disabled unless its server key is configured', () => {
  const configured = provider => provider === 'google';
  assert.equal(getSafeFallbackModel('google/gemini-3.5-flash', 'bad/model', true, configured), 'google/gemini-3.5-flash-lite');
  assert.equal(getSafeFallbackModel('google/gemini-3.5-flash-lite', 'bad/model', false, configured), 'google/gemini-3.8-flash');
  assert.equal(getSafeFallbackModel('google/gemini-3.5-flash', undefined, false, configured), 'google/gemini-3.5-flash-lite');
});

test('OpenAI credentials alone do not enable a model provider', () => {
  const names = ['LEO_LOCAL_MODEL_URL', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'LEO_CHAT_MODEL', 'LEO_REASONING_MODEL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const previousOpenAi = process.env.OPENAI_API_KEY;
  try {
    for (const name of names) delete process.env[name];
    process.env.OPENAI_API_KEY = 'configured';
    assert.throws(() => getDefaultTextModel(), /Gemini is not configured/i);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
    if (previousOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAi;
  }
});

test('whitespace-only Google credentials are treated as unconfigured', () => {
  const oldGeminiKey = process.env.GEMINI_API_KEY;
  const oldGoogleKey = process.env.GOOGLE_API_KEY;
  try {
    process.env.GEMINI_API_KEY = '  ';
    process.env.GOOGLE_API_KEY = '\t';
    assert.equal(getModelProviderStatus().find(item => item.provider === 'google')?.configured, false);
  } finally {
    if (oldGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldGeminiKey;
    if (oldGoogleKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = oldGoogleKey;
  }
});

test('central execution registry contains no direct alternative-provider SDK path', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from ['"]openai['"]|from ['"]@anthropic-ai\/sdk['"]|getOpenAI\(|getTextOpenAI\(/);
  assert.doesNotMatch(source, /client\.chat\.completions|client\.responses\.create|client\.messages\.create/);
  assert.match(source, /https:\/\/api\.groq\.com\/openai\/v1\/chat\/completions/);
  assert.match(source, /Only Gemini model execution is enabled/);
  const legacyAdapter = await readFile(new URL('../lib/leo-system-prompt.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(legacyAdapter, /from ['\"]openai['\"]|new OpenAI|chat\.completions|responses\.create/);
});

test('legacy local models fail closed and realtime voice uses the shared server-side chat route', async () => {
  const { readFile } = await import('node:fs/promises');
  const localRoute = await readFile(new URL('../app/api/offline/chat/route.ts', import.meta.url), 'utf8');
  const realtimeRoute = await readFile(new URL('../app/api/realtime/session/route.ts', import.meta.url), 'utf8');
  const meetingRealtimeRoute = await readFile(new URL('../app/api/meetings/[id]/realtime-session/route.ts', import.meta.url), 'utf8');
  assert.match(localRoute, /LOCAL_MODEL_DISABLED/);
  assert.doesNotMatch(localRoute, /createTextResponse|LEO_LOCAL_MODEL_URL/);
  assert.match(realtimeRoute, /gemini_turn_based/);
  assert.match(realtimeRoute, /enforceUserRateLimit/);
  assert.match(realtimeRoute, /shared-leo-chat/);
  assert.doesNotMatch(realtimeRoute, /authTokens\.create|liveConnectConstraints|gemini_live/);
  assert.doesNotMatch(realtimeRoute, /getOpenAI|clientSecrets\.create|api\.openai\.com/);
  assert.match(meetingRealtimeRoute, /GEMINI_AUDIO_WORKFLOW_NOT_VERIFIED/);
  assert.doesNotMatch(meetingRealtimeRoute, /getOpenAI|clientSecrets\.create|api\.openai\.com/);
});

test('Groq text adapter sends the exact base model ID to the official API endpoint', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedInit;
  process.env.GROQ_API_KEY = 'test-groq-key';
  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return new Response(JSON.stringify({
      choices: [{ message: { role: 'assistant', content: 'Groq response' } }],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await generateText({
      model: 'groq/openai/gpt-oss-120b',
      messages: [
        { role: 'system', content: 'Be precise.' },
        { role: 'user', content: 'Test the fallback.' },
      ],
    });
    assert.equal(capturedUrl, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(capturedInit.headers.Authorization, 'Bearer test-groq-key');
    const body = JSON.parse(capturedInit.body);
    assert.equal(body.model, 'openai/gpt-oss-120b');
    assert.deepEqual(body.messages.map(message => message.role), ['system', 'user']);
    assert.equal(result.provider, 'groq');
    assert.equal(result.model, 'openai/gpt-oss-120b');
    assert.equal(result.text, 'Groq response');
    assert.deepEqual(result.usage, { inputTokens: 11, outputTokens: 7, totalTokens: 18, cachedInputTokens: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousKey;
  }
});

test('Groq tool adapter executes approved tool calls and returns a synthesized answer', async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const originalFetch = globalThis.fetch;
  const requestBodies = [];
  const responses = [
    {
      choices: [{ message: { role: 'assistant', content: null, tool_calls: [
        { id: 'call_1', function: { name: 'lookup_record', arguments: '{"recordId":"r-1"}' } },
      ] } }],
      usage: { prompt_tokens: 8, completion_tokens: 4 },
    },
    {
      choices: [{ message: { role: 'assistant', content: 'The record is available.' } }],
      usage: { prompt_tokens: 10, completion_tokens: 6 },
    },
  ];
  process.env.GROQ_API_KEY = 'test-groq-key';
  globalThis.fetch = async (_url, init) => {
    requestBodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify(responses.shift()), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await generateTextWithTools({
      model: 'groq/qwen/qwen3-32b',
      messages: [{ role: 'user', content: 'Look up record r-1.' }],
      tools: [{ name: 'lookup_record', description: 'Read a record.', inputSchema: { type: 'object', properties: { recordId: { type: 'string' } }, required: ['recordId'] } }],
      executeTool: async (name, args) => ({ text: `${name}:${String(args.recordId)}` }),
      maxToolTurns: 2,
    });
    assert.equal(result.provider, 'groq');
    assert.equal(result.model, 'qwen/qwen3-32b');
    assert.equal(result.text, 'The record is available.');
    assert.deepEqual(result.toolCalls, [{ name: 'lookup_record', success: true }]);
    assert.equal(requestBodies.length, 2);
    assert.equal(requestBodies[0].model, 'qwen/qwen3-32b');
    assert.ok(requestBodies[0].tools.some(tool => tool.function.name === 'lookup_record'));
    assert.ok(requestBodies[1].messages.some(message => message.role === 'tool' && message.tool_call_id === 'call_1'));
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousKey;
  }
});
