import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
const tools = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');

test('Bram repository tools expose branch, PR, diff, and full directory-tree inspection', () => {
  for (const action of ['branch-list','pull-requests','pull-request-diff','repository-tree']) assert.match(route, new RegExp(`action === '${action}'`));
  for (const tool of ['github_branch_list','github_pull_requests','github_pull_request_diff']) assert.match(tools, new RegExp(`name: '${tool}'`));
  assert.match(route, /directories: entries\.filter/);
  assert.match(route, /entries, files:/);
});

test('Bram supports atomic create/update/delete/rename with stale-file and branch-head protection', () => {
  assert.match(route, /action === 'apply-changes'/);
  assert.match(route, /\['create','update','delete','rename'\]/);
  assert.match(route, /expected_sha/);
  assert.match(route, /changed since it was read/);
  assert.match(route, /branch advanced during the edit/);
  assert.match(route, /No ref update was attempted/);
  assert.match(route, /\^\(main\|master\)\$/i);
  assert.match(tools, /name: 'github_apply_changes'/);
  assert.match(tools, /github_apply_changes: 'apply-changes'/);
});

test('Pull request creation and metadata updates are explicit confirmed operations', () => {
  assert.match(route, /action === 'create-pull-request'/);
  assert.match(route, /action === 'update-pull-request'/);
  assert.match(route, /Creating a pull request requires confirm=true/);
  assert.match(route, /Updating a pull request requires confirm=true/);
  assert.match(tools, /name: 'github_create_pull_request'/);
  assert.match(tools, /name: 'github_update_pull_request'/);
});

test('Bram is instructed to inspect full files and distinguish commit, CI, PR, merge, and deployment states', () => {
  assert.match(chat, /complete contents of every file being changed/);
  assert.match(chat, /fresh blob SHA/);
  assert.match(chat, /non-default feature branch/);
  assert.match(chat, /merged, and deployed/);
  assert.match(chat, /github_commit_status/);
});

test('repository write intent includes destructive and PR operations', () => {
  assert.match(chat, /delete\|remove\|rename/);
  assert.match(chat, /open\|create\|update\|close/);
});
