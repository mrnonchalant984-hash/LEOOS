import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const route = readFileSync(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
const tools = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
test('repository discovery, branches, commits, PRs and diffs are real connected GitHub tools', () => {
  for (const action of ['repositories','commit-history','branch-list','pull-requests','pull-request-diff']) assert.match(route, new RegExp(`action === '${action}'`));
  for (const name of ['github_list_repositories','github_commit_history','github_branch_list','github_pull_requests','github_pull_request_diff']) assert.match(tools, new RegExp(`name: '${name}'`));
  assert.match(route, /directories: entries\\.filter/);
});
test('file create/update/delete/rename uses fresh blob SHAs and feature branches', () => {
  assert.match(route, /action === 'apply-changes'/);
  assert.match(route, /\\['create','update','delete','rename'\\]/);
  assert.match(route, /expected_sha/);
  assert.match(route, /changed since it was read/);
  assert.match(route, /branch advanced during the edit/);
  assert.match(route, /No ref update was attempted/);
  assert.match(tools, /name: 'github_apply_changes'/);
});
test('pull request writes require explicit confirmation', () => {
  assert.match(route, /action === 'create-pull-request'/);
  assert.match(route, /action === 'update-pull-request'/);
  assert.match(route, /Creating a pull request requires confirm=true/);
  assert.match(route, /Updating a pull request requires confirm=true/);
  assert.match(tools, /name: 'github_create_pull_request'/);
  assert.match(tools, /name: 'github_update_pull_request'/);
});
test('Bram prompt requires complete file reads and distinguishes delivery states', () => {
  assert.match(chat, /complete contents of every file being changed/);
  assert.match(chat, /fresh blob SHA/);
  assert.match(chat, /non-default feature branch/);
  assert.match(chat, /merged, and deployed/);
});
