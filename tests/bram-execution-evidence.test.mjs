import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const manager = fs.readFileSync(new URL('../lib/agents/manager.ts', import.meta.url), 'utf8');
const tools = fs.readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');

test('Bram records only actual server-executed tool outcomes', () => {
  assert.ok(manager.includes('const executedToolCalls: Array'));
  assert.ok(manager.includes('executedToolCalls.push({ name, success: !result.isError'));
  assert.ok(manager.includes('const toolCalls = executedToolCalls'));
  assert.ok(!manager.includes('const toolCalls = outcome.result.toolCalls'));
});

test('Bram cannot complete source-writing tasks without verified file persistence', () => {
  assert.ok(manager.includes('requiresVerifiedFileWrite'));
  assert.ok(manager.includes('hasVerifiedFileWrite'));
  assert.ok(manager.includes('call.success && call.readback_verified'));
  assert.ok(manager.includes('No project file write was independently verified'));
});

test('save_project_files reads each persisted file back before returning success', () => {
  assert.ok(tools.includes('const saved = await importWorkspaceZip'));
  assert.ok(tools.includes('const readBack = await readWorkspaceTextFile(userId, sourceId, filePath)'));
  assert.ok(tools.includes('readBack.content !== expectedContent'));
  assert.ok(tools.includes('readback_verified: true'));
});

test('workspace source edits also require exact content read-back', () => {
  assert.ok(tools.includes('readBack.content !== args.content'));
  assert.ok(tools.includes('readback_verified: true, verified_path: args.path'));
});
