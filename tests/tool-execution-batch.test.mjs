import test from 'node:test';
import assert from 'node:assert/strict';
import { createToolExecutionBatches, isParallelSafeTool } from '../lib/ai/tool-execution-batch.ts';

test('batches independent read-only tools concurrently while preserving their order', () => {
  const calls = [
    { name: 'get_project_files', id: 'a' },
    { name: 'get_project_status', id: 'b' },
    { name: 'web_research', id: 'c' },
    { name: 'save_project_files', id: 'd' },
    { name: 'get_project_preview_status', id: 'e' },
  ];
  assert.deepEqual(createToolExecutionBatches(calls, 3), [
    calls.slice(0, 3),
    [calls[3]],
    [calls[4]],
  ]);
});

test('never parallelizes writes, deployments, browser actions, or approval actions', () => {
  for (const name of ['save_project_files', 'create_project', 'deploy_project', 'bram_computer_use', 'approve_browser_action', 'run_project_operation']) {
    assert.equal(isParallelSafeTool(name), false, name);
  }
});

test('bounds parallel reads and serializes any call after the concurrency window', () => {
  const calls = Array.from({ length: 5 }, (_, i) => ({ name: 'get_project_status', id: String(i) }));
  assert.deepEqual(createToolExecutionBatches(calls, 2).map(batch => batch.length), [2, 2, 1]);
});
