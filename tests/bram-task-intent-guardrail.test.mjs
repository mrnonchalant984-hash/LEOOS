import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  isExplicitDeploymentRequest,
  isExplicitWebsiteBuildRequest,
  isExplicitWorkspaceWriteRequest,
} from '../lib/agents/workspace-write-intent.ts';

const route = fs.readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const manager = fs.readFileSync(new URL('../lib/agents/manager.ts', import.meta.url), 'utf8');

test('quoted build-failure text inside a competitor report does not become build authorization', () => {
  const message = `Redo the competitor intelligence report using official sources.
I couldn't verify that the website source files were saved to your Braverton workspace, so the build is incomplete.
Please retry the build.
Separately, prepare an engineering capability-gap report explaining what Braverton needs to enable browser automation.`;
  assert.equal(isExplicitWebsiteBuildRequest(message), false);
  assert.equal(isExplicitWorkspaceWriteRequest(message), false);
  assert.equal(isExplicitDeploymentRequest(message), false);
});

test('research and reporting language does not require workspace file persistence', () => {
  const message = 'Research Foundable, compare its capabilities with Braverton, and prepare a cited report.';
  assert.equal(isExplicitWebsiteBuildRequest(message), false);
  assert.equal(isExplicitWorkspaceWriteRequest(message), false);
  assert.equal(isExplicitDeploymentRequest(message), false);
});

test('direct website build instructions still require verified workspace persistence', () => {
  for (const message of [
    'Build a website for my bakery.',
    'Please create a web app for booking appointments.',
    'I want you to build a website for my business.',
    'I need a website for my portfolio.',
  ]) {
    assert.equal(isExplicitWebsiteBuildRequest(message), true, message);
  }
});

test('direct source-edit instructions still require verified workspace persistence', () => {
  for (const message of [
    'Please fix the workspace source files.',
    'Update the API route in the project.',
    'Implement the backend guardrail.',
    'Can you repair the website homepage?',
  ]) {
    assert.equal(isExplicitWorkspaceWriteRequest(message), true, message);
  }
});

test('chat route and delegated Bram tasks share the explicit write-intent gate', () => {
  assert.match(route, /isExplicitDeploymentRequest, isExplicitWebsiteBuildRequest, isExplicitWorkspaceWriteRequest/);
  assert.match(route, /return isExplicitWebsiteBuildRequest\(message\)/);
  assert.match(route, /return isExplicitWorkspaceWriteRequest\(message\)/);
  assert.match(manager, /isExplicitWorkspaceWriteRequest\(task\)/);
  assert.match(manager, /call\.success && call\.readback_verified/);
  assert.match(route, /result\.success && \['save_project_files', 'write_workspace_source_file'\]\.includes\(result\.tool_name\)/);
});
