import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveModel, getDefaultTextModel, ModelProviderError } from '../lib/ai/model-catalog.ts';
import { toolArguments, getGeminiSamplingConfig } from '../lib/ai/provider-registry.ts';
import { generateWithExplicitFallback } from '../lib/ai/provider-fallback.ts';
import { buildBramConversationContext } from '../lib/bram/context-manager.ts';
import { isVerifiedWorkspacePersistence } from '../lib/agents/workspace-save-verification.ts';

test('normal chat and coding use separate Gemini models', () => {
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_CODING_MODEL;
  delete process.env.LEO_CODING_MODEL;
  assert.equal(getDefaultTextModel('chat'), 'google/gemini-3.5-flash-lite');
  assert.equal(getDefaultTextModel('coding'), 'google/gemini-4-hydrogen');
  process.env.GEMINI_CODING_MODEL = 'gemini-4-hydrogen';
  assert.deepEqual(resolveModel(getDefaultTextModel('coding')), { provider: 'google', model: 'gemini-4-hydrogen' });
});

test('unverified Gemini 3.8 IDs are rejected', () => {
  assert.throws(() => resolveModel('google/gemini-3.8-flash'), ModelProviderError);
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

test('bounded exponential backoff retries a transient provider failure', async () => {
  let attempts = 0;
  const delays = [];
  const result = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite', [],
    async () => { attempts += 1; if (attempts === 1) throw new ModelProviderError('temporary overload', 429); return 'recovered'; },
    () => true,
    { maxTransientRetries: 1, delayFn: async ms => { delays.push(ms); } },
  );
  assert.equal(result.result, 'recovered');
  assert.equal(attempts, 2);
  assert.deepEqual(delays, [450]);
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
