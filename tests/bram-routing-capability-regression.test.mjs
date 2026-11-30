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
  assert.match(capabilities, /deployment-status reads and project creation, Git-based production deployment, and deployment deletion/);
  assert.match(capabilities, /Deployment logs, project settings, promote, and rollback are not yet exposed/);
  assert.match(capabilities, /named SQL migration execution using that customer’s access token/);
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
  assert.match(route, /function isPlatformWriteIntent/);
  assert.match(route, /const platformApprovalFollowUp = affirmativeFollowUp && assistantOfferedPlatformChange/);
  assert.match(route, /const platformWriteWorkflow = Boolean\(ctx && !customAgent && platformApprovalFollowUp\)/);
  assert.match(route, /PLATFORM WRITE SAFETY/);
  assert.match(route, /PLATFORM WRITE APPROVAL/);
  assert.match(route, /allowRemoteWrites: websiteWriteWorkflow,/);
  assert.match(route, /allowPlatformWrites: platformWriteWorkflow,/);
  assert.match(orchestrator, /exact write action explicitly requested in the current user message and require confirm=true/);
});

test('informational or conditional platform questions do not enable external writes', () => {
  assert.ok(route.includes("const informational = /\\b(?:how"));
  assert.ok(route.includes("const conditional = /\\b(?:if"));
  assert.match(route, /!negatesAction && !informational && !conditional/);
  assert.match(route, /websiteWriteWorkflow \|\| platformWriteWorkflow \|\| requestedWorkMode/);
});

test('native Vercel and Supabase tools require verified customer connections', () => {
  assert.match(orchestrator, /\.eq\('status', 'verified'\)/);
  assert.match(orchestrator, /connectedProviders\.has\('vercel'\)/);
  assert.match(orchestrator, /connectedProviders\.has\('supabase'\)/);
  assert.match(orchestrator, /supabase_apply_migration/);
  assert.match(orchestrator, /vercel_deploy_git_repo/);
});

test('Vercel production writes are confirmed again at the integration API boundary', async () => {
  const integration = await readFile(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
  assert.match(integration, /Explicit confirmation is required before creating a Vercel project/);
  assert.match(integration, /Explicit confirmation is required before starting a Vercel production deployment/);
  assert.match(integration, /Explicit confirmation is required before running SQL against the connected database/);
});

test('a first platform write request cannot expose mutation tools before a separate approval reply', () => {
  assert.match(route, /const platformWriteIntent = Boolean\(ctx && !customAgent && isPlatformWriteIntent\(message\)\)/);
  assert.match(route, /const platformApprovalFollowUp = affirmativeFollowUp && assistantOfferedPlatformChange/);
  assert.match(route, /const platformWriteWorkflow = Boolean\(ctx && !customAgent && platformApprovalFollowUp\)/);
  assert.match(route, /if \(writeKinds\.includes\(reference\.kind\) && \(!options\.allowPlatformWrites \|\| args\.confirm !== true\)\)/);
});

test('platform writes must match the exact operation and parameters in the approved proposal', () => {
  assert.match(route, /approvedPlatformProposal: platformWriteWorkflow \? lastAssistantMessage : undefined/);
  assert.match(orchestrator, /values\.some\(value => typeof value !== 'string' \|\| !value\.trim\(\) \|\| !proposal\.includes\(value\.trim\(\)\)\)/);
  assert.match(orchestrator, /The requested parameters do not exactly match the operation Bram proposed for approval/);
});

test('capability descriptions disclose the two-step approval requirement', () => {
  assert.match(capabilities, /separate approval of the exact proposed operation and confirm=true/);
  assert.match(capabilities, /separate approval of the exact migration name and SQL/);
});

test('platform approval offer detection accepts approval requests before or after the proposed action', () => {
  assert.match(route, /do you approve\|please approve\|reply approve\|confirm/);
  assert.match(route, /deploy\|redeploy\|promote\|rollback\|apply/);
  assert.match(route, /assistantOfferedPlatformChange/);
});
