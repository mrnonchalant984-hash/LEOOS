import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routeBramRequest } from '../lib/bram/routing.ts';
import { getGeminiSamplingConfig, toolArguments, compactToolResultForModel } from '../lib/ai/provider-registry.ts';
import { getSafeFallbackModels, generateWithExplicitFallback } from '../lib/ai/provider-fallback.ts';
import { ModelProviderError } from '../lib/ai/model-catalog.ts';
import { buildBramConversationContext, classifyBramError } from '../lib/bram/context-manager.ts';
import { isVerifiedWorkspacePersistence } from '../lib/agents/workspace-save-verification.ts';

test('normal questions use Flash-Lite while software engineering work uses the configurable coding model', () => {
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_CODING_MODEL;
  delete process.env.LEO_CODING_MODEL;
  assert.equal(routeBramRequest('Explain what a database index is').model, 'google/gemini-3.5-flash-lite');
  assert.equal(routeBramRequest('Build a multi-file website').model, 'google/gemini-4-hydrogen');
  process.env.GEMINI_CODING_MODEL = 'gemini-4-hydrogen';
  assert.equal(routeBramRequest('Refactor this application').model, 'google/gemini-4-hydrogen');
  process.env.GEMINI_CODING_MODEL = 'gemini-3.8-flash';
  assert.equal(routeBramRequest('Create a web app').model, 'google/gemini-4-hydrogen');
  delete process.env.GEMINI_CODING_MODEL;
});

test('Gemini 4 generation configuration omits temperature and thinking budget', () => {
  assert.deepEqual(getGeminiSamplingConfig('gemini-4-hydrogen', 0.7), {});
  assert.deepEqual(getGeminiSamplingConfig('gemini-3.5-flash-lite', 0.7), { temperature: 0.7 });
});

test('workspace tool arguments above 16 KB remain valid below the 512 KB bound', () => {
  const payload = { files: [{ path: 'app/page.tsx', content: 'x'.repeat(24_000) }, { path: 'app/globals.css', content: 'y'.repeat(24_000) }] };
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) > 16 * 1024);
  assert.ok(toolArguments(payload));
  assert.equal(toolArguments({ files: [{ content: 'x'.repeat(520 * 1024) }] }), null);
});

test('fallback candidates preserve Gemini then xAI then Groq order', () => {
  const candidates = getSafeFallbackModels('google/gemini-3.5-flash-lite', undefined, false, () => true);
  assert.deepEqual(candidates.slice(0, 5), [
    'google/gemini-4-hydrogen',
    'xai/grok-3',
    'xai/grok-3-mini',
    'groq/openai/gpt-oss-120b',
    'groq/qwen/qwen3-32b',
  ]);
});

test('exponential backoff retries transient provider failures with bounded delays', async () => {
  let calls = 0;
  const delays = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    [],
    async () => {
      calls += 1;
      if (calls < 3) throw new ModelProviderError('Temporary overload', 503);
      return 'recovered';
    },
    () => true,
    { maxTransientRetries: 2, baseRetryDelayMs: 450, delayFn: async ms => { delays.push(ms); } },
  );
  assert.equal(outcome.result, 'recovered');
  assert.equal(calls, 3);
  assert.deepEqual(delays, [450, 900]);
});

test('Gemini to xAI fallback retains already completed tool evidence', async () => {
  const completed = [{ tool_name: 'save_project_files', success: true, result: JSON.stringify({ persisted: true, readback_verified: true, files_saved: 2 }) }];
  const attempts = [];
  const outcome = await generateWithExplicitFallback(
    'google/gemini-3.5-flash-lite',
    ['xai/grok-3', 'groq/openai/gpt-oss-120b'],
    async model => {
      attempts.push(model);
      if (model.startsWith('google/')) throw new ModelProviderError('Gemini unavailable', 503);
      assert.equal(completed[0].tool_name, 'save_project_files');
      assert.equal(JSON.parse(completed[0].result).readback_verified, true);
      return { model, completed };
    },
    () => true,
    { maxTransientRetries: 0 },
  );
  assert.equal(outcome.model, 'xai/grok-3');
  assert.deepEqual(attempts, ['google/gemini-3.5-flash-lite', 'xai/grok-3']);
  assert.equal(outcome.result.completed, completed);
});

test('tool-output compaction preserves persistence verification evidence', () => {
  const raw = JSON.stringify({
    success: true, persisted: true, readback_verified: true, projectId: '7c9f8a32-1b4d-4e2a-9f8c-1234567890ab',
    files_saved: 2, verified_files: ['app/page.tsx', 'app/globals.css'], verified_path: 'app/page.tsx',
    revision: 8, deployment_url: 'https://preview.example', error: null, code: 'OK', huge: 'z'.repeat(30_000),
  });
  const compact = JSON.parse(compactToolResultForModel(raw, 2_000));
  for (const key of ['success', 'persisted', 'readback_verified', 'projectId', 'files_saved', 'verified_files', 'verified_path', 'revision', 'deployment_url', 'error', 'code']) {
    assert.ok(key in compact, `missing ${key}`);
  }
});

test('model-aware context compaction grants Hydrogen a larger deterministic history budget', () => {
  const history = Array.from({ length: 45 }, (_, index) => ({
    role: 'user',
    content: `Must preserve requirement ${index}. ${'detail '.repeat(400)}\nAlways keep acceptance criterion ${index}.`,
  }));
  const lite = buildBramConversationContext(history, 'Current task', '', { model: 'google/gemini-3.5-flash-lite' });
  const hydrogen = buildBramConversationContext(history, 'Current task', '', { model: 'google/gemini-4-hydrogen' });
  assert.ok(hydrogen.summary.length > lite.summary.length);
  assert.equal(hydrogen.currentMessage, 'Current task');
});

test('Bram classifies auth, quota, context, timeout, provider and stream errors accurately', () => {
  assert.equal(classifyBramError(401).code, 'AUTH_OR_SESSION');
  assert.equal(classifyBramError(429).code, 'RATE_LIMIT_OR_QUOTA');
  assert.equal(classifyBramError(400, 'input token count exceeds context window').code, 'CONTEXT_LIMIT');
  assert.equal(classifyBramError(504, 'timeout').code, 'TIMEOUT');
  assert.equal(classifyBramError(503, 'provider down').code, 'PROVIDER_UNAVAILABLE');
  assert.equal(classifyBramError(502, 'stream interrupted before completion').code, 'STREAM_INTERRUPTED');
  assert.equal(classifyBramError(0, 'fetch failed').code, 'NETWORK_FAILURE');
});

test('workspace persistence gate rejects incomplete evidence and merge edits preserve unrelated files', () => {
  assert.equal(isVerifiedWorkspacePersistence('save_project_files', JSON.stringify({
    success: true, projectId: '7c9f8a32-1b4d-4e2a-9f8c-1234567890ab', persisted: true,
    readback_verified: true, files_saved: 1, verified_files: ['app/page.tsx'],
  })), true);
  assert.equal(isVerifiedWorkspacePersistence('save_project_files', JSON.stringify({
    success: true, projectId: '7c9f8a32-1b4d-4e2a-9f8c-1234567890ab', persisted: true,
    readback_verified: false, files_saved: 1, verified_files: ['app/page.tsx'],
  })), false);
  const workspace = fs.readFileSync(new URL('../lib/workspace-source.ts', import.meta.url), 'utf8');
  const merge = workspace.slice(workspace.indexOf('export async function mergeWorkspaceFiles'), workspace.indexOf('export async function replaceWorkspaceTextFiles'));
  assert.match(merge, /if \(!zip\.file\(path\)\) zip\.file\(path, content\)/);
  assert.match(merge, /zip\.file\(path, content\)/);
  assert.match(merge, /readBack\.content !== expectedContent/);
});
