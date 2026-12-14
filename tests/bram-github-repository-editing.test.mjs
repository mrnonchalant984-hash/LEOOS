import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { containsGithubSecret, isSafeGithubPath, isSafeGithubRef, isSensitiveGithubPath } from '../lib/integrations/github-repository-security.ts';
import { hasExplicitRepositoryWriteIntent } from '../lib/agents/repository-policy.ts';
const route = readFileSync(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
const tools = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chat = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const repositoryPolicy = readFileSync(new URL('../lib/agents/repository-policy.ts', import.meta.url), 'utf8');
const security = readFileSync(new URL('../lib/integrations/github-repository-security.ts', import.meta.url), 'utf8');

test('GitHub OAuth/App credentials are loaded only from the authenticated user integration', () => {
  assert.ok(route.includes(".eq('user_id', userId)"));
  assert.ok(route.includes("getGitHubAppInstallationTokenForId(installationId, { login: accountLogin, type: accountType })"));
  assert.ok(route.includes("accountLogin"));
  assert.ok(route.includes("accountType"));
  assert.ok(!route.includes('process.env.GITHUB_TOKEN'));
  assert.ok(route.includes("Authentication required."));
  assert.ok(route.includes("enforceUserRateLimit(ctx.user.id, 'customer-integration-operation'"));
  assert.ok(route.includes("permissions.push !== true"));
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
  assert.ok(route.includes('containsGithubSecret'));
  assert.ok(security.includes('private[-_]?key'));
  assert.ok(route.includes('isSensitiveGithubPath'));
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

test('GitHub path and ref validators reject traversal and unsafe ref syntax', () => {
  assert.equal(isSafeGithubPath('src/app.ts'), true);
  assert.equal(isSafeGithubPath('.gitignore'), true);
  assert.equal(isSensitiveGithubPath('.env.local'), true);
  assert.equal(isSensitiveGithubPath('node_modules/pkg/index.js'), true);
  assert.equal(isSensitiveGithubPath('src/app.ts'), false);
  assert.equal(isSensitiveGithubPath('src/credentials.json'), true);
  for (const path of ['../secret.txt','src/../../secret.txt','/etc/passwd','src\\\\file.ts','src//file.ts']) assert.equal(isSafeGithubPath(path), false, path);
  assert.equal(isSafeGithubRef('feature/bram-work'), true);
  for (const ref of ['../main','feature/../main','main?query','feature\\\\branch','refs//heads/main']) assert.equal(isSafeGithubRef(ref), false, ref);
});

test('GitHub secret scanner detects common provider credentials and key material', () => {
  for (const secret of ['-----BEGIN PRIVATE KEY-----','ghp_abcdefghijklmnopqrstuvwxyz0123456789','github_pat_abcdefghijklmnopqrstuvwxyz0123456789','GEMINI_API_KEY=not-a-real-key','TAVILY_API_KEY=not-a-real-key','xoxb-12345678901234567890']) assert.equal(containsGithubSecret(secret), true, secret);
  assert.equal(containsGithubSecret('const greeting = "hello";'), false);
});

test('legacy single and multi-file writes require explicit feature branches and source SHA for updates', () => {
  assert.ok(route.includes('File commits require an explicit non-default feature branch.'));
  assert.ok(route.includes('Read the complete existing file with github_read_file and pass its current expected_sha'));
  assert.ok(route.includes('Read ${file.path} with github_read_file and pass its current expected_sha'));
  assert.ok(tools.includes("required: ['repo', 'branch', 'files', 'confirm']"));
  assert.ok(route.includes('?ref=${encodeURIComponent(targetBranch)}'));
});

test('Bram activity UI maps GitHub tools to truthful operation-specific execution labels', () => {
  const widget = readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  for (const label of ['Inspecting authorized repositories','Reading source file','Creating working branch','Updating repository files','Checking GitHub Actions','Reviewing commit diff','Creating pull request']) assert.ok(widget.includes(label));
});

test('repository write intent remains enabled when merge and deployment are explicitly prohibited', () => {
  assert.match(chat, /hasExplicitRepositoryWriteIntent/);
  assert.match(repositoryPolicy, /implement/);
  assert.equal(hasExplicitRepositoryWriteIntent('Implement the requested repository changes, but do not merge or deploy.'), true);
});

test('repository write intent uses explicit word-boundary matching and ignores merge/deploy prohibitions', async () => {
  const { hasExplicitRepositoryWriteIntent } = await import('../lib/agents/repository-policy.ts');
  assert.equal(hasExplicitRepositoryWriteIntent('Create a new branch and add the requested file.'), true);
  assert.equal(hasExplicitRepositoryWriteIntent('Please implement the fix, but do not merge or deploy.'), true);
  assert.equal(hasExplicitRepositoryWriteIntent('Could you explain how to implement this?'), false);
  assert.equal(hasExplicitRepositoryWriteIntent('The implementation is broken.'), false);
  assert.equal(hasExplicitRepositoryWriteIntent('I want you to update the repository.'), true);
});

test('GitHub tool audit records safe repository metadata without source contents', () => {
  assert.ok(tools.includes('githubToolAuditMetadata'));
  assert.ok(tools.includes('recordBramExecutionEvent'));
  assert.ok(tools.includes('phase: \'github_repository\''));
  assert.ok(tools.includes('operation_types'));
  assert.ok(tools.includes('changed_files'));
  assert.ok(!tools.includes('metadata.content'));
});
