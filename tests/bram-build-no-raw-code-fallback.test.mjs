import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');

test('Bram does not present generated source as a completed build without a verified save', () => {
  assert.match(chat, /if \(buildMode\) \{/);
  assert.match(chat, /result\.success && \['save_project_files', 'write_workspace_source_file'\]\.includes\(result\.tool_name\)/);
  assert.match(chat, /I won't send you raw code to copy and paste/);
  assert.match(chat, /the build is incomplete/);
});
