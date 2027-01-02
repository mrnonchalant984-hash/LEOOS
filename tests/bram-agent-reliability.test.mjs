import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveModel, getDefaultTextModel, getAutoCodingModel, ModelProviderError } from '../lib/ai/model-catalog.ts';
import { toolArguments, getGeminiSamplingConfig } from '../lib/ai/provider-registry.ts';
import { generateWithExplicitFallback } from '../lib/ai/provider-fallback.ts';
import { buildBramConversationContext } from '../lib/bram/context-manager.ts';
import { isVerifiedWorkspacePersistence } from '../lib/agents/workspace-save-verification.ts';
import fs from 'node:fs';
import { getSafeFallbackModels } from '../lib/ai/provider-fallback.ts';
import { compactToolResultForModel } from '../lib/ai/provider-registry.ts';

test('normal chat and coding use separate Gemini models', () => {
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_CODING_MODEL;
  delete process.env.LEO_CODING_MODEL;
  assert.equal(getDefaultTextModel('chat'), 'google/gemini-3.5-flash-lite');
  assert.equal(getDefaultTextModel('coding'), 'google/gemini-4-hydrogen');
  process.env.GEMINI_CODING_MODEL = 'gemini-4-hydrogen';
  assert.deepEqual(resolveModel(getDefaultTextModel('coding')), { provider: 'google', model: 'gemini-4-hydrogen' });
  process.env.LEO_CHAT_MODEL = 'gemini-4-hydrogen';
  assert.equal(getDefaultTextModel('chat'), 'google/gemini-3.5-flash-lite');
  process.env.XAI_API_KEY = 'test-xai-key';
  process.env.GEMINI_CODING_MODEL = 'xai/grok-3';
  assert.equal(getDefaultTextModel('coding'), 'google/gemini-4-hydrogen');
  delete process.env.LEO_CHAT_MODEL;
  delete process.env.XAI_API_KEY;
});

test('Gemini 3.8 Flash is an approved Auto coding model', () => {
  assert.deepEqual(resolveModel('google/gemini-3.8-flash'), { provider: 'google', model: 'gemini-3.8-flash' });
  process.env.GEMINI_API_KEY = 'test-key';
  assert.equal(getAutoCodingModel(), 'google/gemini-3.8-flash');
});

test('Gemini 4 sampling config omits temperature', () => {
  assert.deepEqual(getGeminiSamplingConfig('gemini-4-hydrogen', 0.4), {});
  assert.deepEqual(getGeminiSamplingConfig('gemini-3.5-flash-lite', 0.4), { temperature: 0.4 });
});

test('workspace tool arguments above 16 KB are accepted up to 512 KB', () => {
  const large = { source: 'x'.repeat(24_000) };
  assert.equal(toolArguments(large), large);
  assert.equal(toolArguments({ source: 'x'.repeat(540_000) }), null);
});

test('a 429 rotates immediately to the alternate Gemini model without sleeping or retrying the primary', async () => {
  const calls = [];
  const delays = [];
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite', ['google/gemini-3.8-flash'],
    async model => { calls.push(model); if (calls.length === 1) throw new ModelProviderError('temporary overload', 429, true); return 'recovered'; },
    () => true,
    { delayFn: async ms => { delays.push(ms); } },
  );
  assert.equal(result.result, 'recovered');
  assert.deepEqual(calls, ['google/gemini-3.5-flash-lite', 'google/gemini-3.8-flash']);
  assert.deepEqual(delays, []);
});

test('Gemini to xAI fallback retains completed tool results in shared state', async () => {
  const state = { toolResults: [{ tool_name: 'save_project_files', success: true, result: 'verified' }] };
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite', ['xai/grok-3'],
    async model => { if (model.startsWith('google/')) throw new ModelProviderError('Gemini unavailable', 503); return state.toolResults.length; },
    () => true,
    { maxTransientRetries: 0 },
  );
  assert.equal(result.model, 'xai/grok-3');
  assert.equal(result.result, 1);
});

test('conversation compaction keeps the current instruction and persisted summary', () => {
  const history = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `Turn ${i}: ${'detail '.repeat(300)}` }));
  const result = buildBramConversationContext(history, 'Keep every current requirement.', 'Persisted project summary.');
  assert.equal(result.currentMessage, 'Keep every current requirement.');
  assert.match(result.summary, /Persisted project summary/);
  assert.ok(result.recent.length > 0);
});

test('tool output compaction preserves persistence and deployment evidence', async () => {
  const { compactToolResultForModel } = await import('../lib/ai/provider-registry.ts');
  const payload = { success: true, persisted: true, readback_verified: true, projectId: '123e4567-e89b-42d3-a456-426614174000', files_saved: 4, verified_files: ['src/a.tsx'], deployment_url: 'https://example.vercel.app', large: 'x'.repeat(20_000) };
  const compacted = JSON.parse(compactToolResultForModel(JSON.stringify(payload), 2_000));
  assert.equal(compacted.persisted, true);
  assert.equal(compacted.readback_verified, true);
  assert.equal(compacted.files_saved, 4);
  assert.equal(compacted.deployment_url, 'https://example.vercel.app');
});

test('Bram error classification distinguishes auth, quota, context, timeout, provider and stream failures', async () => {
  const { classifyBramError } = await import('../lib/bram/context-manager.ts');
  assert.deepEqual(classifyBramError(401), { code: 'AUTH_OR_SESSION', status_code: 401, retryable: false });
  assert.equal(classifyBramError(429).code, 'RATE_LIMIT_OR_QUOTA');
  assert.equal(classifyBramError(400, 'maximum context tokens exceeded').code, 'CONTEXT_LIMIT');
  assert.equal(classifyBramError(504).code, 'TIMEOUT');
  assert.equal(classifyBramError(503).code, 'PROVIDER_UNAVAILABLE');
  assert.equal(classifyBramError(0, 'network failure').code, 'NETWORK_FAILURE');
  assert.equal(classifyBramError(400, 'tool argument validation failed').code, 'TOOL_VALIDATION_FAILED');
  assert.equal(classifyBramError(502, 'stream interrupted').code, 'STREAM_INTERRUPTED');
});

test('workspace persistence requires persisted and readback-verified evidence', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  assert.equal(isVerifiedWorkspacePersistence('save_project_files', JSON.stringify({
    success: true, persisted: true, readback_verified: true, projectId: id, files_saved: 2, verified_files: ['src/a.tsx'],
  })), true);
  assert.equal(isVerifiedWorkspacePersistence('save_project_files', JSON.stringify({
    success: true, persisted: true, readback_verified: false, projectId: id, files_saved: 2, verified_files: ['src/a.tsx'],
  })), false);
  assert.equal(isVerifiedWorkspacePersistence('write_workspace_source_file', JSON.stringify({
    persisted: true, readback_verified: true, verified_path: 'src/a.tsx', revision: 2,
  })), true);
});

test('Auto routing keeps ordinary chat on Flash-Lite and implementation on Gemini 3.8 Flash', () => {
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_CODING_MODEL;
  delete process.env.LEO_CODING_MODEL;
  const routing = fs.readFileSync(new URL('../lib/bram/routing.ts', import.meta.url), 'utf8');
  assert.match(routing, /const codingIntent = implementationIntent/);
  assert.ok(routing.includes('getAutoChatModel()'));
  assert.ok(routing.includes('getAutoCodingModel()'));
  process.env.GEMINI_CODING_MODEL = 'gemini-4-hydrogen';
  assert.equal(getDefaultTextModel('coding'), 'google/gemini-4-hydrogen');
  assert.equal(getAutoCodingModel(), 'google/gemini-3.8-flash');
  delete process.env.GEMINI_CODING_MODEL;
});

test('fallback registry orders secondary Gemini, xAI Grok and then Groq', () => {
  const candidates = getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, () => true);
  assert.deepEqual(candidates.slice(0, 5), [
    'google/gemini-3.8-flash',
    'xai/grok-3',
    'xai/grok-3-mini',
    'groq/openai/gpt-oss-120b',
    'groq/qwen/qwen3.8-27b',
  ]);
});

test('tool output compaction retains all save and preview verification fields', () => {
  const payload = {
    success: true, persisted: true, readback_verified: true,
    projectId: '123e4567-e89b-42d3-a456-426614174000', files_saved: 2,
    verified_files: ['app/page.tsx', 'app/globals.css'], verified_path: 'app/page.tsx',
    revision: 9, deployment_url: 'https://preview.example', error: null, code: 'OK',
    large: 'x'.repeat(24_000),
  };
  const compact = JSON.parse(compactToolResultForModel(JSON.stringify(payload), 2_000));
  for (const key of ['success', 'persisted', 'readback_verified', 'projectId', 'files_saved', 'verified_files', 'verified_path', 'revision', 'deployment_url', 'error', 'code']) {
    assert.ok(key in compact, `missing ${key}`);
  }
});

test('Hydrogen receives a larger deterministic conversation-summary budget than Flash-Lite', () => {
  const history = Array.from({ length: 45 }, (_, index) => ({
    role: 'user',
    content: `Must preserve requirement ${index}. ${'detail '.repeat(400)}\\nAlways keep acceptance criterion ${index}.`,
  }));
  const lite = buildBramConversationContext(history, 'Current task', '', { model: 'google/gemini-3.5-flash-lite' });
  const hydrogen = buildBramConversationContext(history, 'Current task', '', { model: 'google/gemini-4-hydrogen' });
  assert.ok(hydrogen.summary.length > lite.summary.length);
});

test('workspace source merge preserves unrelated files and verifies every changed file', () => {
  const workspace = fs.readFileSync(new URL('../lib/workspace-source.ts', import.meta.url), 'utf8');
  const merge = workspace.slice(workspace.indexOf('export async function mergeWorkspaceFiles'), workspace.indexOf('export async function replaceWorkspaceTextFiles'));
  assert.match(merge, /if \(!zip\.file\(path\)\) zip\.file\(path, content\)/);
  assert.match(merge, /zip\.file\(path, content\)/);
  assert.match(merge, /readBack\.content !== expectedContent/);
});


test('Braverton system instructions use actual line breaks and provider errors name their provider', () => {
  const route = fs.readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const provider = fs.readFileSync(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.equal(route.includes('"\\\\nAUTHORITATIVE BRAVERTON'), false);
  assert.equal(route.includes('"\\\\nUse this knowledge'), false);
  assert.equal(route.includes("'\\\\nIN-CHAT BROWSER"), false);
  assert.match(provider, /providerLabel = provider === 'google' \? 'Gemini' : provider === 'xai' \? 'xAI Grok' : 'Groq'/);
  assert.ok(!provider.includes('ModelProviderError(`Gemini model ${model}'));
});
