import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('MCP save_project_files accepts both path maps and path/content arrays', () => {
  const source = read('lib/mcp/server.ts');
  assert.match(source, /files: z\.union\(\[/);
  assert.match(source, /z\.record\(z\.string\(\), z\.string\(\)\)/);
  assert.match(source, /z\.array\(z\.object\(\{ path: z\.string\(\)\.min\(1\)\.max\(240\), content: z\.string\(\)\.max\(256_000\) \}\)\)/);
  assert.match(source, /Object\.fromEntries\(files\.map\(file => \[file\.path, file\.content\]\)\)/);
  assert.match(source, /projects\.saveProjectFiles\(userId, project_id, normalizedFiles\)/);
});

test('in-chat save_project_files normalizes object-map payloads as well as arrays', () => {
  const source = read('lib/ai/tool-orchestrator.ts');
  assert.match(source, /Array\.isArray\(args\.files\)/);
  assert.match(source, /Object\.entries\(rawFiles as Record<string, unknown>\)/);
  assert.match(source, /fileEntries\.length > fileBatchLimit/);
  assert.match(source, /plan allows up to \$\{fileBatchLimit\} files per generation/);
});
