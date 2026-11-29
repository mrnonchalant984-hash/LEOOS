import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const route = readFileSync(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
const tools = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');

test('GitHub OAuth/App credentials are loaded only from the authenticated user integration', () => {
  assert.ok(route.includes(".eq('user_id', userId)"));
  assert.ok(route.includes("getGitHubAppInstallationTokenForId(installationId)"));
  assert.ok(!route.includes('process.env.GITHUB_TOKEN'));
  assert.ok(route.includes("Authentication required."));
});

test('repository discovery, directory inspection, branches, commits, PRs, comparisons and CI are real GitHub API tools', () => {
  for (const action of ['repositories','repository-tree','read-file','create-branch','commit-history','branch-list','pull-requests','pull-request-diff','pull-request-details','pull-request-files','commit-diff','compare-refs','actions-runs','commit-status']) assert.ok(route.includes(`action === '${action}'`));
  for (const name of ['github_list_repositories','github_repository_tree','github_read_file','github_create_branch','github_commit_history','github_branch_list','github_pull_requests','github_pull_request_diff','github_pull_request_details','github_pull_request_files','github_commit_diff','github_compare_refs','github_actions_runs','github_commit_status']) assert.ok(tools.includes(`name: '${name}'`));
  assert.ok(route.includes('directories: entries.filter'));
});

test('file create/update/delete/rename uses fresh blob SHAs, non-default branches and verified read-back', () => {
  assert.ok(route.includes("action === 'apply-changes'"));
  assert.ok(route.includes("['create','update','delete','rename']"));
  assert.ok(route.includes('expected_sha'));
  assert.ok(route.includes('changed since it was read'));
  assert.ok(route.includes('branch advanced during the edit'));
  assert.ok(route.includes('No ref update was attempted'));
  assert.ok(route.includes('assertGithubRepoWritable'));
  assert.ok(route.includes('permissions.push !== true'));
  assert.ok(route.includes('verifiedRef'));
  assert.ok(route.includes('source_removed: sourceResponse.status === 404'));
  assert.ok(route.includes('destinationMatches && sourceResponse.status === 404'));
  assert.ok(route.includes('expected_sha before updating it'));
  assert.ok(route.includes('one or more file contents did not pass GitHub read-back verification'));
  assert.ok(tools.includes("name: 'github_apply_changes'"));
});

test('secret/path protections, API failures, rate limits and explicit destructive confirmation fail closed', () => {
  assert.ok(route.includes('containsRepositorySecret'));
  assert.ok(route.includes('private[-_]?key'));
  assert.ok(route.includes('ProviderOperationError(detail.slice(0, 400), response.status'));
  assert.ok(route.includes('retry_after'));
  assert.ok(route.includes('requires confirm=true'));
  assert.ok(route.includes("branch.split('/').some(part => part === '.' || part === '..')"));
});

test('Bram prompt requires complete file reads and honest delivery states', () => {
  assert.ok(chat.includes('complete contents of every file being changed'));
  assert.ok(chat.includes('fresh blob SHA'));
  assert.ok(chat.includes('non-default feature branch'));
  assert.ok(chat.includes('github_actions_runs'));
  assert.ok(chat.includes('merged, and deployed'));
});
