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
  assert.match(source, /authorized_github_user_id/);
  assert.match(source, /authorized_github_user_login/);
});

test('GitHub App callback proves the installation is accessible to the authenticated GitHub identity', async () => {
  const callback = await read('app/api/integrations/github-app/callback/route.ts');
  const appStart = await read('app/api/integrations/github-app/start/route.ts');
  const userCallback = await read('app/api/integrations/github-app/authorize-callback/route.ts');
  assert.match(appStart, /GITHUB_APP_CLIENT_ID/);
  assert.match(appStart, /GITHUB_APP_CLIENT_SECRET/);
  assert.match(appStart, /response\.cookies\.set\('braverton_github_app_state'/);
  assert.match(userCallback, /GITHUB_APP_CLIENT_ID/);
  assert.match(userCallback, /GITHUB_APP_CLIENT_SECRET/);
  assert.match(userCallback, /github_app_user_token_ciphertext/);
  assert.match(userCallback, /request\.cookies\.get\('braverton_github_app_state'\)/);
  assert.match(callback, /github_app_user_token_ciphertext/);
  assert.match(callback, /request\.cookies\.get\('braverton_github_app_state'\)/);
  assert.match(callback, /metadata: \{ auth_method: 'github_app_installation', return_to: returnTo \}/);
  assert.match(callback, /\.eq\('user_id', stateRow\.user_id\)/);
  assert.match(callback, /api\.github\.com\/user\/installations/);
  assert.match(callback, /String\(item\.id \|\| ''\) === installationId/);
  assert.match(callback, /String\(item\.account\?\.id \|\| ''\) === String\(account\.id\)/);
  assert.match(callback, /if \(!installationOwnedByUser\)/);
  assert.match(callback, /membership\.role !== 'admin'/);
  assert.match(callback, /membership\.state !== 'active'/);
  assert.match(callback, /permissions\.members === 'read'/);
  assert.match(callback, /installation_id: installationId/);
  assert.match(callback, /installation_account_id: String\(account\.id\)/);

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
  assert.match(migration, /metadata ->> 'authorized_github_user_id' is null/);
  assert.match(migration, /metadata ->> 'authorized_github_user_login' is null/);
  assert.match(migration, /status = 'verification_failed'/);
  assert.match(migration, /GITHUB_APP_OWNERSHIP_UNVERIFIED/);
});
