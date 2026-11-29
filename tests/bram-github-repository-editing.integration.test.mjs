import test from 'node:test';
import assert from 'node:assert/strict';

const baseUrl = process.env.BRAVERTON_GITHUB_TEST_BASE_URL || '';
const sessionCookie = process.env.BRAVERTON_GITHUB_TEST_SESSION_COOKIE || '';
const repository = process.env.BRAVERTON_GITHUB_TEST_REPO || '';
const enabled = process.env.BRAVERTON_GITHUB_TEST_ALLOW_WRITES === 'true' &&
  /^https:\/\//.test(baseUrl) && sessionCookie.length > 20 &&
  /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) &&
  repository.toLowerCase() !== 'mrnonchalant984-hash/leoos';

test('live Braverton GitHub route can create, update, read back and delete files on a dedicated test branch', {
  skip: enabled ? false : 'Requires an explicitly enabled staging URL, test-user session cookie, and dedicated non-production GitHub test repository.',
}, async () => {
  const call = async (action, body) => {
    const response = await fetch(new URL('/api/integrations/github/' + action, baseUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error('Braverton GitHub route ' + action + ' failed with HTTP ' + response.status + ': ' + String(data.error || 'unknown error'));
    return data.result;
  };

  const suffix = Date.now().toString(36);
  const branch = 'bram-integration-test-' + suffix;
  const path = '__braverton_test__/repository-editing-' + suffix + '.txt';
  let fileSha = null;
  let branchCreated = false;

  try {
    const repositories = await call('repositories', {});
    assert.ok((repositories.repositories || []).some(item => item.full_name === repository), 'The connected user must have access to the dedicated test repository.');

    await call('create-branch', { repo: repository, branch, confirm: true });
    branchCreated = true;

    const created = await call('apply-changes', {
      repo: repository, branch, confirm: true, message: 'test: create Bram integration fixture',
      operations: [{ operation: 'create', path, content: 'bram repository editing integration test v1\n' }],
    });
    assert.equal(created.committed, true);
    assert.equal(created.pushed, true);
    assert.equal(created.verified, true);
    assert.ok(/^[0-9a-f]{40}$/i.test(created.commit_sha));

    let file = await call('read-file', { repo: repository, branch, path });
    assert.equal(file.content, 'bram repository editing integration test v1\n');
    fileSha = file.sha;

    const updated = await call('apply-changes', {
      repo: repository, branch, confirm: true, message: 'test: update Bram integration fixture',
      operations: [{ operation: 'update', path, expected_sha: fileSha, content: 'bram repository editing integration test v2\n' }],
    });
    assert.equal(updated.verified, true);

    file = await call('read-file', { repo: repository, branch, path });
    assert.equal(file.content, 'bram repository editing integration test v2\n');
    fileSha = file.sha;

    const deleted = await call('apply-changes', {
      repo: repository, branch, confirm: true, message: 'test: delete Bram integration fixture',
      operations: [{ operation: 'delete', path, expected_sha: fileSha }],
    });
    assert.equal(deleted.verified, true);
    assert.ok(/^[0-9a-f]{40}$/i.test(deleted.commit_sha));

    const diff = await call('commit-diff', { repo: repository, sha: deleted.commit_sha });
    assert.equal(typeof diff.diff, 'string');
    assert.ok(diff.diff.includes(path));
  } finally {
    if (branchCreated && fileSha) {
      try {
        const current = await call('read-file', { repo: repository, branch, path });
        await call('apply-changes', {
          repo: repository, branch, confirm: true, message: 'test: cleanup Bram integration fixture',
          operations: [{ operation: 'delete', path, expected_sha: current.sha }],
        });
      } catch {
        // The fixture is already deleted or the staging connection failed; preserve the original test failure.
      }
    }
  }
});
