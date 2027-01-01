import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ModelProviderError } from '../lib/ai/model-catalog.ts';
import { generateWithExplicitFallback } from '../lib/ai/provider-fallback.ts';
import { retryProviderRequest, retryStreamBeforeFirstChunk } from '../lib/ai/provider-retry.ts';
import { createToolExecutionState, consumeProviderCall, executeToolOnce } from '../lib/ai/tool-execution-state.ts';

const PRIMARY = 'google/gemini-4-hydrogen';
const FALLBACK = 'google/gemini-3.5-flash-lite';

test('primary Gemini HTTP 503 recovers through the approved Gemini fallback', async () => {
  const calls = [];
  const result = await generateWithExplicitFallback(PRIMARY, FALLBACK, async model => {
    calls.push(model);
    if (model === PRIMARY) throw new ModelProviderError('primary unavailable', 503);
    return { text: 'recovered answer' };
  }, () => true, { maxTransientRetries: 0 });
  assert.deepEqual(calls, [PRIMARY, FALLBACK]);
  assert.equal(result.result.text, 'recovered answer');
  assert.equal(result.fallback_used, true);
});

test('fallback Gemini HTTP 502 is surfaced with both provider failures', async () => {
  const calls = [];
  await assert.rejects(generateWithExplicitFallback(PRIMARY, FALLBACK, async model => {
    calls.push(model);
    throw new ModelProviderError(model === PRIMARY ? 'primary unavailable' : 'fallback unavailable', model === PRIMARY ? 503 : 502);
  }, () => true, { maxTransientRetries: 0 }), /Primary model gemini-4-hydrogen and the available Gemini\/xAI Grok\/Groq fallback chain failed/);
  assert.deepEqual(calls, [PRIMARY, FALLBACK]);
});

test('both Gemini models temporarily unavailable exhaust bounded attempts without looping', async () => {
  const calls = [];
  await assert.rejects(generateWithExplicitFallback(PRIMARY, FALLBACK, async model => {
    calls.push(model);
    throw new ModelProviderError('temporarily unavailable', model === PRIMARY ? 503 : 502);
  }, () => true, { maxFallbackAttempts: 1, maxTransientRetries: 0 }));
  assert.deepEqual(calls, [PRIMARY, FALLBACK]);
});

test('bounded exponential backoff retries transient provider failures and stops at its cap', async () => {
  let attempts = 0;
  const delays = [];
  const result = await retryProviderRequest(async () => {
    attempts += 1;
    if (attempts < 3) throw { status: 503 };
    return 'ok';
  }, { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 500, random: () => 0, sleep: async ms => delays.push(ms) });
  assert.equal(result, 'ok');
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [50, 100]);
});


test('transient socket and fetch failures are retryable but client validation errors are not', async () => {
  let attempts = 0;
  const value = await retryProviderRequest(async () => {
    attempts += 1;
    if (attempts === 1) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
    return 'network recovered';
  }, { maxAttempts: 2, baseDelayMs: 50, sleep: async () => {} });
  assert.equal(value, 'network recovered');
  assert.equal(attempts, 2);
  let clientAttempts = 0;
  await assert.rejects(retryProviderRequest(async () => {
    clientAttempts += 1;
    throw { status: 400 };
  }, { maxAttempts: 3, sleep: async () => {} }));
  assert.equal(clientAttempts, 1);
});

test('one failed tool among five successful calls is retained in the request result ledger', async () => {
  const state = createToolExecutionState('bram-request-5');
  for (let i = 0; i < 5; i += 1) {
    const result = await executeToolOnce(state, `read_tool_${i}`, { id: i }, async () => ({ text: `result-${i}` }));
    assert.equal(result.isError, undefined);
  }
  const failed = await executeToolOnce(state, 'read_tool_failed', { id: 6 }, async () => ({ text: 'permission denied', isError: true }));
  assert.equal(failed.isError, true);
  assert.equal(state.toolResults.length, 6);
  assert.equal(state.toolResults.filter(item => item.success).length, 5);
  assert.equal(state.toolResults.find(item => item.tool_name === 'read_tool_failed')?.result, 'permission denied');
});

test('successful tool results survive primary failure and are reused during fallback continuation', async () => {
  const state = createToolExecutionState('bram-resume-1');
  let sideEffects = 0;
  const args = { project_id: 'project-1', operation: 'read' };
  const result = await generateWithExplicitFallback(PRIMARY, FALLBACK, async model => {
    if (model === PRIMARY) {
      for (let i = 0; i < 5; i += 1) {
        await executeToolOnce(state, `tool_${i}`, { index: i }, async () => {
          sideEffects += 1;
          return { text: `completed-${i}` };
        });
      }
      throw new ModelProviderError('primary continuation failed', 503);
    }
    assert.equal(state.toolResults.length, 5);
    assert.deepEqual(state.toolResults.map(item => item.result), ['completed-0', 'completed-1', 'completed-2', 'completed-3', 'completed-4']);
    await executeToolOnce(state, 'create_invoice', args, async () => {
      sideEffects += 1;
      return { text: 'created' };
    });
    return { text: 'Final response includes all five completed results.' };
  }, () => true, { maxTransientRetries: 0 });
  assert.equal(result.result.text, 'Final response includes all five completed results.');
  assert.equal(state.toolResults.length, 6);
  assert.equal(sideEffects, 6);
});

test('non-idempotent tool calls are not duplicated within one chat request', async () => {
  const state = createToolExecutionState('bram-idempotency-1');
  let created = 0;
  const execute = () => executeToolOnce(state, 'create_project', { name: 'Demo', type: 'website' }, async () => {
    created += 1;
    return { text: 'project-created-once' };
  });
  const [first, second] = await Promise.all([execute(), execute()]);
  assert.equal(created, 1);
  assert.equal(first.text, second.text);
  assert.equal(state.toolResults.length, 1);
});



test('only read-only operations receive one bounded retry after a failed result', async () => {
  const state = createToolExecutionState('bram-safe-retry-1');
  let reads = 0;
  const read = () => executeToolOnce(state, 'get_workspace_source_manifest', { project_id: 'p1' }, async () => {
    reads += 1;
    return reads === 1 ? { text: 'temporary read failure', isError: true } : { text: 'manifest loaded' };
  }, 6, true);
  assert.equal((await read()).isError, true);
  assert.equal((await read()).text, 'manifest loaded');
  assert.equal(reads, 2);

  let writes = 0;
  const write = () => executeToolOnce(state, 'create_project', { name: 'Demo' }, async () => {
    writes += 1;
    return { text: 'write outcome uncertain', isError: true };
  }, 6, false);
  assert.equal((await write()).isError, true);
  assert.equal((await write()).isError, true);
  assert.equal(writes, 1);
});

test('tool execution budget is global across fallback and cached completed operations remain reusable', async () => {
  const state = createToolExecutionState('bram-tool-budget-1');
  let executions = 0;
  const run = (name, id) => executeToolOnce(state, name, { id }, async () => {
    executions += 1;
    return { text: `ok-${id}` };
  }, 6);
  for (let i = 0; i < 6; i += 1) assert.equal((await run(`read_${i}`, i)).isError, undefined);
  assert.equal((await run('write_seventh', 7)).isError, true);
  assert.equal((await run('read_0', 0)).text, 'ok-0');
  assert.equal(executions, 6);
  assert.equal(state.toolCallCount, 6);
});

test('stream interruption before first visible chunk can retry safely', async () => {
  let attempts = 0;
  const chunks = [];
  const result = await retryStreamBeforeFirstChunk(async emit => {
    attempts += 1;
    if (attempts === 1) throw { status: 503 };
    emit('recovered');
    return 'complete';
  }, chunk => chunks.push(chunk), { maxAttempts: 2, baseDelayMs: 50, sleep: async () => {} });
  assert.equal(result, 'complete');
  assert.equal(attempts, 2);
  assert.deepEqual(chunks, ['recovered']);
});

test('stream interruption after visible text is never replayed', async () => {
  let attempts = 0;
  const chunks = [];
  await assert.rejects(retryStreamBeforeFirstChunk(async emit => {
    attempts += 1;
    emit('partial text');
    throw { status: 503 };
  }, chunk => chunks.push(chunk), { maxAttempts: 3, baseDelayMs: 50, sleep: async () => {} }));
  assert.equal(attempts, 1);
  assert.deepEqual(chunks, ['partial text']);
});

test('provider continuation is bounded and the chat route returns partial results with a request ID', async () => {
  const state = createToolExecutionState('bram-limit-1');
  for (let i = 0; i < 24; i += 1) assert.equal(consumeProviderCall(state, 24), true);
  assert.equal(consumeProviderCall(state, 24), false);
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const registry = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.match(route, /createToolExecutionState\(requestId\)/);
  assert.match(route, /executionState: toolExecutionState/);
  assert.doesNotMatch(route, /partial_results:/);
  const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(widget, /d\.partial_results/);
  assert.doesNotMatch(widget, /That took a bit too much detail at once/);
  assert.match(widget, /const failureMessage = e instanceof Error \? e\.message\.trim\(\) : ""/);
  assert.match(widget, /isGenericNetworkFailure/);
  assert.match(widget, /Bram couldn't reach the service to complete this request/);
  assert.match(widget, /partialResponseRef\.current/);
  assert.match(route, /request_id: requestId/);
  const streamRoute = await readFile(new URL('../app/api/chat/stream/route.ts', import.meta.url), 'utf8');
  assert.match(streamRoute, /x-request-id/);
  assert.match(streamRoute, /request_id: requestId/);
  assert.match(registry, /executionState\.conversation/);
  assert.match(registry, /executeToolOnce\(executionState/);
  assert.match(registry, /consumeProviderCall\(executionState, 24\)/);
});

test('chat route streams progress and a structured completion event while preserving JSON fast paths', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(route, /return NextResponse\\.json\\(/);
  assert.match(route, /new ReadableStream/);
  assert.match(route, /writeEvent\\('progress'/);
  assert.match(route, /writeEvent\\(isError \\? 'error' : 'done'/);
  assert.match(route, /'Content-Type': 'text\\/event-stream; charset=utf-8'/);
  assert.match(route, /_httpStatus: response\\.status/);
});;
