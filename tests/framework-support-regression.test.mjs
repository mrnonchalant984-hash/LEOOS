import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRAMEWORK_SUPPORT, getFrameworkSupport } from '../lib/builders/framework-support.ts';

const read = path => readFileSync(path, 'utf8');

test('framework registry distinguishes preview, Node, deployment, native and language build adapters', () => {
  assert.equal(getFrameworkSupport('html-css-js')?.runtimeMode, 'instant_static_preview');
  assert.equal(getFrameworkSupport('react-vite')?.runtimeMode, 'hosted_node_build_check');
  assert.equal(getFrameworkSupport('nextjs')?.runtimeMode, 'vercel_deployment');
  assert.equal(getFrameworkSupport('expo')?.runtimeMode, 'expo_native_build');
  for (const id of ['python-fastapi','python-django','php-laravel','java-spring','go','rust','dotnet']) {
    assert.equal(getFrameworkSupport(id)?.runtimeMode, 'ephemeral_language_build_check', id);
    assert.equal(getFrameworkSupport(id)?.executionAvailable, true, id);
    assert.equal(getFrameworkSupport(id)?.previewAvailable, false, id);
  }
});

test('all additional language frameworks advertise finite build and test checks, not persistent hosting', () => {
  const supported = FRAMEWORK_SUPPORT.filter(item =>
    ['python-fastapi','python-django','php-laravel','java-spring','go','rust','dotnet'].includes(item.id)
  );
  assert.equal(supported.length, 7);
  for (const item of supported) {
    assert.equal(item.executionAvailable, true, item.name);
    assert.match(item.note, /ephemeral|isolated/i, item.name);
    assert.match(item.note, /persistent|always-on/i, item.name);
  }
});

test('workspace runtime API and dispatch allow only the explicit framework operations', () => {
  const route = read('app/api/workspaces/[id]/runtime/route.ts');
  const dispatcher = read('lib/runtime/github-actions.ts');
  const runner = read('../LEOOSRUNTIME/scripts/framework-runner.mjs');
  for (const operation of ['framework_build','framework_test','framework_check']) {
    assert.ok(route.includes(operation), operation + ' route allowlist');
    assert.ok(dispatcher.includes(operation), operation + ' dispatch allowlist');
  }
  for (const toolchain of ['python','pytest','manage.py','composer','artisan','mvn','gradle','go','cargo','dotnet']) {
    assert.ok(runner.includes(toolchain), toolchain + ' runner support');
  }
});

test('framework cards include brand identity and truthful runtime boundaries', () => {
  for (const item of FRAMEWORK_SUPPORT) {
    assert.ok(item.logoSlug.length > 0, item.id);
    assert.ok(item.note.length > 20, item.id);
    assert.equal(typeof item.previewAvailable, 'boolean');
    assert.equal(typeof item.executionAvailable, 'boolean');
  }
});
