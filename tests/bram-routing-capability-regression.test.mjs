import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const capabilities = await readFile(new URL('../app/api/bram/capabilities/route.ts', import.meta.url), 'utf8');
const orchestrator = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');

test('unrelated questions cannot inherit stale project type from earlier chat history', () => {
  assert.match(route, /const requestedProjectType = customAgent \? null : inferProjectType\(message\) \?\?\s*\(\(shortBuildContinuation \|\| affirmativeBuildContinuation\) \? recentProjectType : null\)/);
  assert.match(route, /if \(requestedProjectType && \(isExplicitBuildIntent\(message\) \|\| shortBuildContinuation \|\| affirmativeBuildContinuation\)\)/);
  assert.match(route, /else if \(explicitBuildIntent && requestedProjectType && projectBuilder && !buildMode\)/);
});

test('genuine website build requests and explicit assistant-offered continuations retain builder setup', () => {
  assert.match(route, /const shortBuildContinuation = hasRecentBuildRequest && affirmativeFollowUp && assistantOfferedWorkspaceChange/);
  assert.match(route, /const affirmativeBuildContinuation = Boolean\(/);
  assert.match(route, /isExplicitBuildIntent\(message\) \|\| shortBuildContinuation \|\| affirmativeBuildContinuation/);
});

test('platform capability reporting does not imply unrestricted database administration', () => {
  assert.match(capabilities, /does not imply unrestricted SQL, schema, or migration administration/);
  assert.match(capabilities, /account_scoped_read/);
});

test('Vercel management gaps and Supabase admin boundaries are reported honestly', () => {
  assert.match(capabilities, /Native Vercel project, deployment-log, settings, promote, and rollback administration tools are not registered/);
  assert.match(capabilities, /direct schema and migration administration is not exposed as a native Bram tool/);
});

test('repository writes remain explicitly gated by request intent, approval flag, and confirmation', () => {
  assert.match(orchestrator, /if \(writeKinds\.includes\(reference\.kind\) && \(!options\.allowRepositoryWrites \|\| args\.confirm !== true\)\)/);
  assert.match(orchestrator, /Repository writes require an explicit user request and confirm=true/);
});

test('owner platform status is enabled only through the owner authorization gate', () => {
  assert.match(route, /allowPlatformStatusRead: owner/);
  assert.match(orchestrator, /if \(!options\?\.allowPlatformStatusRead \|\| agentPolicy\?\.agentId && agentPolicy\.agentId !== 'bram'\)/);
});

test('Vercel deployment requires explicit current-message intent and a separate confirmation flag', () => {
  assert.match(orchestrator, /confirm: \{ type: 'boolean', const: true, description: 'Set true only after the user explicitly approved this deployment\.' \}/);
  assert.match(orchestrator, /if \(!options\?\.allowDeployment \|\| args\.confirm !== true\)/);
});

test('explicit Vercel and Supabase operations can expose approved remote write tools', () => {
  assert.match(route, /function isApprovedPlatformWriteIntent/);
  assert.match(route, /const platformWriteWorkflow = Boolean\(ctx && !customAgent && isApprovedPlatformWriteIntent\(message\)\)/);
  assert.match(route, /allowRemoteWrites: websiteWriteWorkflow \|\| platformWriteWorkflow/);
  assert.match(orchestrator, /exact write action explicitly requested in the current user message and require confirm=true/);
});

test('informational or conditional platform questions do not enable external writes', () => {
  assert.ok(route.includes("const informational = /\\b(?:how"));
  assert.ok(route.includes("const conditional = /\\b(?:if"));
  assert.match(route, /!negatesAction && !informational && !conditional/);
  assert.match(route, /websiteWriteWorkflow \|\| platformWriteWorkflow \|\| requestedWorkMode/);
});
