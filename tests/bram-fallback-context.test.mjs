import test from 'node:test';
import assert from 'node:assert/strict';
import { compactBramMessagesForFallback, compactBramToolDefinitionsForFallback } from '../lib/bram/context-manager.ts';

test('fallback compaction preserves system policy and complete current instruction', () => {
  const current = 'Build a complete website with these exact requirements. '.repeat(20);
  const messages = [
    { role: 'system', content: 'SYSTEM POLICY' },
    { role: 'user', content: 'old'.repeat(1200) },
    { role: 'assistant', content: 'older answer'.repeat(1200) },
    { role: 'user', content: current },
  ];
  const compacted = compactBramMessagesForFallback(messages, 2400);
  assert.equal(compacted[0].content, 'SYSTEM POLICY');
  assert.equal(compacted.at(-1).content, current);
  assert.ok(compacted.reduce((sum, item) => sum + item.content.length, 0) <= 2400);
});

test('fallback compaction preserves latest context and does not mutate original messages', () => {
  const messages = [
    { role: 'system', content: 'policy' },
    { role: 'user', content: 'old requirement'.repeat(300) },
    { role: 'assistant', content: 'old response'.repeat(300) },
    { role: 'user', content: 'latest context' },
    { role: 'user', content: 'CURRENT FULL REQUEST' },
  ];
  const before = structuredClone(messages);
  const compacted = compactBramMessagesForFallback(messages, 180);
  assert.deepEqual(messages, before);
  assert.equal(compacted.at(-1).content, 'CURRENT FULL REQUEST');
  assert.ok(compacted.some(item => item.content === 'latest context'));
  assert.ok(compacted.reduce((sum, item) => sum + item.content.length, 0) <= 180);
});

test('fallback compaction rejects only when system policy plus current request exceed budget', () => {
  assert.throws(() => compactBramMessagesForFallback([
    { role: 'system', content: 'policy'.repeat(20) },
    { role: 'user', content: 'current'.repeat(20) },
  ], 100), /current instruction and required system context exceed/);
});


test('Builder fallback exposes only compact workspace persistence and read tools', () => {
  const tools = [
    { name: 'web_research', description: 'Search the public web '.repeat(100), inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'q'.repeat(2000) } }, required: ['query'] } },
    { name: 'bram_computer_use', description: 'Browser automation '.repeat(100), inputSchema: { type: 'object', properties: { url: { type: 'string' } } } },
    { name: 'save_project_files', description: 'Save workspace files '.repeat(100), inputSchema: { type: 'object', properties: { project_id: { type: 'string', description: 'p'.repeat(2000) }, files: { type: 'array', description: 'f'.repeat(2000), items: { type: 'object', properties: { path: { type: 'string', description: 'x'.repeat(2000) }, content: { type: 'string' } }, required: ['path', 'content'] } }, required: ['project_id', 'files'] } } },
    { name: 'read_workspace_source_file', description: 'Read a workspace source file '.repeat(100), inputSchema: { type: 'object', properties: { path: { type: 'string', description: 'r'.repeat(2000) } }, required: ['path'] } },
    { name: 'get_project_files', description: 'List project files '.repeat(100), inputSchema: { type: 'object', properties: { project_id: { type: 'string' } }, required: ['project_id'] } },
  ];
  const compacted = compactBramToolDefinitionsForFallback(tools);
  assert.deepEqual(compacted.map(tool => tool.name), [
    'save_project_files', 'read_workspace_source_file', 'get_project_files',
  ]);
  assert.ok(compacted.reduce((sum, tool) => sum + JSON.stringify(tool).length, 0) <= 12_000);
  assert.ok(compacted.every(tool => tool.description.length <= 120));
  assert.ok(compacted.every(tool => !JSON.stringify(tool).includes('web_research')));
});

test('Builder fallback tool compaction drops optional declarations instead of throwing on a tight budget', () => {
  const tools = [
    { name: 'save_project_files', description: 'Save project files', inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: 'large'.repeat(1000) },
        files: { type: 'array', description: 'large'.repeat(1000), items: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } },
        optional_metadata: { type: 'object', description: 'optional'.repeat(1000), properties: { notes: { type: 'string' } } },
      },
      required: ['project_id', 'files'],
    } },
  ];
  assert.doesNotThrow(() => compactBramToolDefinitionsForFallback(tools, 600));
  const [tool] = compactBramToolDefinitionsForFallback(tools, 2_000);
  assert.ok(tool);
  assert.deepEqual(tool.inputSchema.required, ['project_id', 'files']);
  assert.equal('optional_metadata' in (tool.inputSchema.properties || {}), false);
});
