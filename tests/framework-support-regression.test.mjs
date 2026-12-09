import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAMEWORK_SUPPORT, getFrameworkSupport } from '../lib/builders/framework-support.ts';

test('framework registry distinguishes instant preview, hosted checks, Vercel and native Expo', () => {
  assert.equal(getFrameworkSupport('html-css-js')?.runtimeMode, 'instant_static_preview');
  assert.equal(getFrameworkSupport('html-css-js')?.previewAvailable, true);
  assert.equal(getFrameworkSupport('react-vite')?.runtimeMode, 'hosted_node_build_check');
  assert.equal(getFrameworkSupport('nextjs')?.runtimeMode, 'vercel_deployment');
  assert.equal(getFrameworkSupport('expo')?.runtimeMode, 'expo_native_build');
  assert.equal(getFrameworkSupport('python-fastapi')?.runtimeMode, 'source_generation_only');
});

test('backend frameworks are not advertised as runnable before their adapters exist', () => {
  const unimplementedBackends = FRAMEWORK_SUPPORT.filter(item =>
    ['python-fastapi','python-django','php-laravel','java-spring','go','rust','dotnet'].includes(item.id)
  );
  assert.equal(unimplementedBackends.length, 7);
  for (const item of unimplementedBackends) {
    assert.equal(item.executionAvailable, false, item.name);
    assert.equal(item.previewAvailable, false, item.name);
  }
});

test('every framework entry has an official brand asset slug and explicit runtime boundary', () => {
  for (const item of FRAMEWORK_SUPPORT) {
    assert.ok(item.logoSlug.length > 0, item.id);
    assert.ok(item.note.length > 20, item.id);
    assert.equal(typeof item.previewAvailable, 'boolean');
    assert.equal(typeof item.executionAvailable, 'boolean');
  }
});
