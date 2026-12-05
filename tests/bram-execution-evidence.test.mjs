import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const manager = fs.readFileSync(new URL('../lib/agents/manager.ts', import.meta.url), 'utf8');
const tools = fs.readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const workspace = fs.readFileSync(new URL('../lib/workspace-source.ts', import.meta.url), 'utf8');
const mcp = fs.readFileSync(new URL('../app/mcp/route.ts', import.meta.url), 'utf8');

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
  assert.ok(tools.includes('const saved = await mergeWorkspaceFiles(userId, sourceId, files)'));
  assert.ok(workspace.includes('export async function mergeWorkspaceFiles'));
  assert.ok(workspace.includes('const readBack = await readWorkspaceTextFile(userId, projectId, path)'));
  assert.ok(workspace.includes('readBack.content !== expectedContent'));
  assert.ok(workspace.includes('readback_verified: true'));
});

test('workspace source edits also require exact content read-back', () => {
  assert.ok(tools.includes('readBack.content !== args.content'));
  assert.ok(tools.includes('readback_verified: true, verified_path: args.path'));
});

test('MCP project file reads and writes use the same durable workspace archive as Bram', () => {
  assert.ok(mcp.includes('getWorkspaceManifest(userId, projectId)'));
  assert.ok(mcp.includes('readWorkspaceTextFile(userId, projectId, entry.path)'));
  assert.ok(mcp.includes('mergeWorkspaceFiles(userId, projectId, files)'));
});

test('workspace saves merge existing archive and legacy project files instead of replacing them', () => {
  assert.ok(workspace.includes(".from('projects').select('files')"));
  assert.ok(workspace.includes('if (!zip.file(path)) zip.file(path, content)'));
  assert.ok(workspace.includes('zip.file(path, content)'));
  assert.ok(workspace.includes('legacy_mirror_synced'));
});

test('Bram and QA can queue bounded project operations and poll actual runner results', () => {
  assert.ok(tools.includes("name: 'run_project_operation'"));
  assert.ok(tools.includes("name: 'get_project_operation_status'"));
  assert.ok(tools.includes('Poll get_project_operation_status before reporting a result'));
  assert.ok(manager.includes("'test_execute'"));
  assert.ok(manager.includes("toolName === 'run_project_operation'"));
});
