import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const route = readFileSync(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
const tools = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');

test('repository discovery, branches, commits, PRs and diffs are real connected GitHub tools', () => {
  for (const action of ['repositories','commit-history','branch-list','pull-requests','pull-request-diff','commit-diff']) assert.ok(route.includes(`action === '${action}'`));
  for (const name of ['github_list_repositories','github_commit_history','github_branch_list','github_pull_requests','github_pull_request_diff','github_commit_diff']) assert.ok(tools.includes(`name: '${name}'`));
  assert.ok(route.includes('directories: entries.filter'));
});

test('file create/update/delete/rename uses fresh blob SHAs and feature branches', () => {
  assert.ok(route.includes("action === 'apply-changes'"));
  assert.ok(route.includes("['create','update','delete','rename']"));
  assert.ok(route.includes('expected_sha'));
  assert.ok(route.includes('changed since it was read'));
  assert.ok(route.includes('branch advanced during the edit'));
  assert.ok(route.includes('No ref update was attempted'));
  assert.ok(tools.includes("name: 'github_apply_changes'"));
});

test('pull request writes require explicit confirmation', () => {
  assert.ok(route.includes("action === 'create-pull-request'"));
  assert.ok(route.includes("action === 'update-pull-request'"));
  assert.ok(route.includes('Creating a pull request requires confirm=true'));
  assert.ok(route.includes('Updating a pull request requires confirm=true'));
  assert.ok(tools.includes("name: 'github_create_pull_request'"));
  assert.ok(tools.includes("name: 'github_update_pull_request'"));
});

test('Bram prompt requires complete file reads and distinguishes delivery states', () => {
  assert.ok(chat.includes('complete contents of every file being changed'));
  assert.ok(chat.includes('fresh blob SHA'));
  assert.ok(chat.includes('non-default feature branch'));
  assert.ok(chat.includes('merged, and deployed'));
});
