import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('GitHub connection writes cannot supply App installation identity fields', async () => {
  const source = await read('lib/integrations/customer-connections.ts');
  assert.match(source, /githubAllowedKeys = new Set\(\['token', 'token_type', 'scope'\]\)/);
  assert.match(source, /GitHub App installation identity is managed by Braverton/);
  assert.match(source, /getBoundGitHubAppInstallationId/);
  assert.match(source, /binding\.installation_id !== installationId/);
  assert.match(source, /binding\.installation_account_id/);
});

test('GitHub App callback proves the installation is accessible to the authenticated GitHub identity', async () => {
  const callback = await read('app/api/integrations/github-app/callback/route.ts');
  const oauthStart = await read('app/api/integrations/oauth/start/route.ts');
  assert.match(callback, /\.eq\('user_id', stateRow\.user_id\)/);
  assert.match(callback, /api\.github\.com\/user\/installations/);
  assert.match(callback, /String\(item\.id \|\| ''\) === installationId/);
  assert.match(callback, /String\(item\.account\?\.id \|\| ''\) === String\(account\.id\)/);
  assert.match(callback, /if \(!installationOwnedByUser\)/);
  assert.match(callback, /installation_id: installationId/);
  assert.match(callback, /installation_account_id: String\(account\.id\)/);
  assert.match(oauthStart, /'read:org'/);
});

test('every customer GitHub App token-minting route requires the server-written tenant binding', async () => {
  const paths = [
    'app/api/integrations/[provider]/[action]/route.ts',
    'app/api/build-deploy/route.ts',
    'app/api/workspaces/[id]/github/route.ts',
    'app/api/workspaces/[id]/github-sync/route.ts',
    'lib/integrations/chat-status.ts',
  ];
  for (const path of paths) {
    const source = await read(path);
    assert.match(source, /getBoundGitHubAppInstallationId\(/, path);
  }
});

test('legacy GitHub App rows without ownership proof are invalidated until reconnect', async () => {
  const migration = await read('supabase/migrations/20261214120000_bind_github_app_installations_to_user.sql');
  assert.match(migration, /metadata ->> 'installation_id' is null/);
  assert.match(migration, /metadata ->> 'installation_account_id' is null/);
  assert.match(migration, /status = 'verification_failed'/);
  assert.match(migration, /GITHUB_APP_OWNERSHIP_UNVERIFIED/);
});
