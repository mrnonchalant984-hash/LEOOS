import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectWorkspaceRuntime,
  resolveWorkspaceRuntimeOperation,
} from '../lib/runtime/workspace-adapter.ts';

test('detects supported root-level runtime manifests', () => {
  const cases = [
    [['package.json'], 'node'],
    [['requirements.txt'], 'python'],
    [['pyproject.toml'], 'python'],
    [['composer.json'], 'php'],
    [['pom.xml'], 'java'],
    [['build.gradle.kts'], 'java'],
    [['go.mod'], 'go'],
    [['Cargo.toml'], 'rust'],
    [['Braverton.sln'], 'dotnet'],
    [['Braverton.csproj'], 'dotnet'],
    [['index.html'], 'static'],
  ];
  for (const [files, expected] of cases) {
    assert.equal(detectWorkspaceRuntime(files).id, expected, files.join(','));
  }
});

test('does not select nested dependency manifests as the project root runtime', () => {
  assert.deepEqual(detectWorkspaceRuntime(['examples/demo/package.json', 'src/main.py']), {
    id: 'unknown',
    manifest: null,
  });
});

test('preserves Node operation names supported by the existing runner', () => {
  for (const operation of ['install', 'test', 'typecheck', 'lint', 'build']) {
    assert.deepEqual(resolveWorkspaceRuntimeOperation('node', operation), {
      supported: true,
      operation,
    });
  }
});

test('maps non-Node build and test operations to framework runner adapters', () => {
  for (const runtime of ['python', 'php', 'java', 'dotnet', 'go', 'rust']) {
    assert.equal(resolveWorkspaceRuntimeOperation(runtime, 'build').operation, 'framework_build');
    assert.equal(resolveWorkspaceRuntimeOperation(runtime, 'test').operation, 'framework_test');
    assert.equal(resolveWorkspaceRuntimeOperation(runtime, 'typecheck').operation, 'framework_check');
  }
});

test('fails closed for unsupported framework install and lint operations', () => {
  for (const runtime of ['python', 'php', 'java', 'dotnet', 'go', 'rust']) {
    assert.equal(resolveWorkspaceRuntimeOperation(runtime, 'install').supported, false);
    assert.equal(resolveWorkspaceRuntimeOperation(runtime, 'lint').supported, false);
  }
});

test('does not run package operations against unknown or static projects', () => {
  assert.equal(resolveWorkspaceRuntimeOperation('unknown', 'build').supported, false);
  assert.equal(resolveWorkspaceRuntimeOperation('static', 'build').supported, true);
  assert.equal(resolveWorkspaceRuntimeOperation('static', 'test').supported, false);
});
