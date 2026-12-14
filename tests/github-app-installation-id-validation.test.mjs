import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const installationIdPattern = /^\d{1,20}$/;

test('GitHub App installation IDs accept numeric IDs up to 20 digits only', () => {
  for (const value of ['1', '12345678901234567890', '987654321']) {
    assert.equal(installationIdPattern.test(value), true, value);
  }
  for (const value of ['', '0x123', '123abc', '123\\456', '-123', '123456789012345678901']) {
    assert.equal(installationIdPattern.test(value), false, value);
  }
});

test('all GitHub App entry points use the shared numeric installation binding validator', async () => {
  const buildRoute = await read('app/api/build-deploy/route.ts');
  const integrationRoute = await read('app/api/integrations/[provider]/[action]/route.ts');
  const bindingHelper = await read('lib/integrations/customer-connections.ts');
  assert.match(buildRoute, /getBoundGitHubAppInstallationId\\(config, data\\.metadata\\)/);
  assert.match(integrationRoute, /getBoundGitHubAppInstallationId\\(config, data\\.metadata\\)/);
  assert.ok(bindingHelper.includes("!/^\\\\d{1,20}$/.test(installationId)"), 'shared validator must accept numeric installation IDs');
  assert.ok(!bindingHelper.includes("!/^\\\\\\\d{1,20}$/.test(installationId)"), 'shared validator must not use the double-escaped pattern');
});
