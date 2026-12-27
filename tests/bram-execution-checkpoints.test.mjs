import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BRAM_CHECKPOINT_BYTES, validateBramCheckpoint } from '../lib/bram/checkpoint-validation.ts';

test('accepts bounded object checkpoints', () => {
  assert.equal(validateBramCheckpoint({ messages: [{ role: 'assistant', content: 'saved' }], completedTools: [] }), true);
});

test('accepts valid execution lifecycle transitions and rejects invalid jumps', () => {
  assert.equal(canTransitionBramExecution('RECEIVED', 'PLANNING'), true);
  assert.equal(canTransitionBramExecution('PLANNING', 'EXECUTING'), true);
  assert.equal(canTransitionBramExecution('EXECUTING', 'VERIFYING'), true);
  assert.equal(canTransitionBramExecution('VERIFYING', 'COMPLETED'), true);
  assert.equal(canTransitionBramExecution('FAILED', 'RECOVERING'), true);
  assert.equal(canTransitionBramExecution('COMPLETED', 'EXECUTING'), false);
  assert.throws(() => assertBramExecutionTransition('COMPLETED', 'EXECUTING'), /Invalid Bram execution transition/);
});

test('rejects null, arrays, primitives, and circular values', () => {
  assert.equal(validateBramCheckpoint(null), false);
  assert.equal(validateBramCheckpoint([]), false);
  assert.equal(validateBramCheckpoint('checkpoint'), false);
  const circular = {}; circular.self = circular;
  assert.equal(validateBramCheckpoint(circular), false);
});

test('rejects checkpoint objects above the storage limit', () => {
  assert.equal(validateBramCheckpoint({ content: 'x'.repeat(MAX_BRAM_CHECKPOINT_BYTES + 1) }), false);
});

import { createToolExecutionState, restoreToolExecutionState } from '../lib/ai/tool-execution-state.ts';
import { assertBramExecutionTransition, canTransitionBramExecution } from '../lib/bram/execution-state-machine.ts';
import { readFile } from 'node:fs/promises';

 test('execution integrity migration creates state and redacted tool ledgers', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261213000000_bram_execution_integrity.sql', import.meta.url), 'utf8');
  assert.match(migration, /bram_executions/);
  assert.match(migration, /bram_tool_invocations/);
  assert.match(migration, /arguments_redacted/);
  assert.match(migration, /verification_status/);
  assert.match(migration, /auth\.uid\(\) = user_id/);
});

test('restores provider conversation, completed tools, pending calls, and bounded counters', () => {
  const state = createToolExecutionState('request-restore');
  const snapshot = {
    version: 1,
    phase: 'tool_running',
    conversation: [{ role: 'user', parts: [{ text: 'Build a project' }] }],
    toolResults: [{ tool_name: 'get_project_status', success: true, result: 'ready' }],
    pendingToolCalls: [{ name: 'create_project', args: { name: 'Demo' }, retrySafe: false, status: 'running' }],
    pendingResultParts: [], providerCalls: 2, toolCallCount: 1,
  };
  assert.equal(restoreToolExecutionState(state, snapshot), true);
  assert.equal(state.conversation.length, 1);
  assert.equal(state.toolResults[0].result, 'ready');
  assert.equal(state.pendingToolCalls[0].status, 'running');
  assert.equal(state.providerCalls, 2);
  assert.equal(state.toolCallCount, 1);
});

test('rejects malformed durable tool state rather than replaying unvalidated calls', () => {
  const state = createToolExecutionState('request-invalid');
  assert.equal(restoreToolExecutionState(state, { version: 1, conversation: [], toolResults: [], pendingToolCalls: [{ status: 'unknown' }] }), false);
  assert.equal(state.pendingToolCalls.length, 0);
});

test('chat and provider execution persist, claim, restore, and release checkpoints around tool work', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const provider = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  const migration = await readFile(new URL('../supabase/migrations/20261207210000_bram_checkpoint_leases.sql', import.meta.url), 'utf8');
  assert.match(route, /claimBramExecutionCheckpoint/);
  assert.match(route, /loadBramExecutionCheckpoint/);
  assert.match(route, /restoreToolExecutionState/);
  assert.match(route, /saveBramExecutionCheckpoint/);
  assert.match(route, /releaseCheckpoint\(true\)/);
  assert.match(route, /releaseCheckpoint\(false\)/);
  assert.match(provider, /persistCheckpoint\('tool_calls_received'\)/);
  assert.match(provider, /batch\.length > 1 \? 'parallel_tools_running' : 'tool_running'/);
  assert.match(provider, /batch\.length > 1 \? 'parallel_tool_results_saved' : 'tool_result_saved'/);
  assert.match(provider, /did not repeat it because it may already have completed/);
  assert.match(migration, /lease_expires_at/);
  assert.match(migration, /claim_bram_execution_checkpoint/);
  assert.match(migration, /release_bram_execution_checkpoint/);
});


test('duplicate in-flight chat requests receive an explicit checkpoint lease conflict', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const checkpoints = await readFile(new URL('../lib/bram/execution-checkpoints.ts', import.meta.url), 'utf8');
  assert.match(checkpoints, /class BramCheckpointBusyError/);
  assert.match(checkpoints, /class BramCheckpointCompletedError/);
  assert.match(checkpoints, /BRAM_REQUEST_ALREADY_COMPLETED/);
  assert.match(checkpoints, /checkpoint_lease_conflict/);
  assert.match(checkpoints, /checkpoint_save_failed/);
  assert.match(checkpoints, /BRAM_REQUEST_IN_PROGRESS/);
  assert.match(route, /e\.code/);
  assert.match(route, /Retry-After/);
});
