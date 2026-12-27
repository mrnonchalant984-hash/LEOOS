import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { issuePlatformApprovalToken, verifyPlatformApprovalToken } from '../lib/integrations/platform-approval.ts';

const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const capabilities = await readFile(new URL('../app/api/bram/capabilities/route.ts', import.meta.url), 'utf8');
const orchestrator = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');

test('unrelated questions cannot inherit stale project type from earlier chat history', () => {
  assert.match(route, /const requestedProjectType = customAgent \? null : inferProjectType\(message\) \?\?\s*\(\(shortBuildContinuation \|\| affirmativeBuildContinuation \|\| projectSaveFollowUp\) \? recentProjectType : null\)/);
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
  assert.match(capabilities, /deployment-status and bounded build-log reads, safe project-settings inspection, project creation/);
  assert.match(capabilities, /bounded build-log reads, safe project-settings inspection/);
  assert.match(capabilities, /metadata-only schema inspection \(schemas, tables, columns, RLS flags, and policies\)/);
});

test('repository writes remain explicitly gated by request intent, approval flag, and confirmation', () => {
  assert.match(orchestrator, /if \(writeKinds\.includes\(reference\.kind\) && \(!options\.allowRepositoryWrites \|\| args\.confirm !== true\)\)/);
  assert.match(orchestrator, /Repository writes require an explicit user request and confirm=true/);
});

test('owner platform status is enabled only through the owner authorization gate', () => {
  assert.match(route, /allowPlatformStatusRead: configuredOwner/);
  assert.match(orchestrator, /configuredOwner && options\?\.allowPlatformStatusRead === true/);
  assert.match(orchestrator, /adminOnlyToolNames\.has\(tool\.name\)/);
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
  assert.match(route, /allowPlatformOperations: platformOperationsWorkflow/);
  assert.match(route, /allowPlatformWrites: platformWriteWorkflow/);
});

test('native Vercel and Supabase tools require verified customer connections', () => {
  assert.match(orchestrator, /\.eq\('status', 'verified'\)/);
  assert.match(orchestrator, /connectedProviders\.has\('vercel'\)/);
  assert.match(orchestrator, /connectedProviders\.has\('supabase'\)/);
  assert.match(orchestrator, /supabase_apply_migration/);
  assert.match(orchestrator, /vercel_deploy_git_repo/);
});

test('Vercel and Supabase mutations require signed, exact-scope approval at the integration API boundary', async () => {
  const integration = await readFile(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
  assert.match(integration, /verifyPlatformApprovalToken\(/);
  assert.match(integration, /'vercel:create-project'/);
  assert.match(integration, /'supabase:apply-migration'/);
  assert.match(integration, /valid, unexpired approval for this exact operation, target, and parameter set/);
  assert.match(integration, /framework.length > 64/);
});

test('a first platform write request cannot expose mutation tools before a separate approval reply', () => {
  assert.match(route, /const platformWriteIntent = Boolean\(ctx && !customAgent && isPlatformWriteIntent\(message\)\)/);
  assert.match(route, /const platformApprovalFollowUp = affirmativeFollowUp && assistantOfferedPlatformChange/);
  assert.match(route, /const platformWriteWorkflow = Boolean\(ctx && !customAgent && platformApprovalFollowUp\)/);
  assert.match(orchestrator, /if \(writeKinds\.includes\(reference\.kind\) && \(!options\?\.allowPlatformWrites \|\| args\.confirm !== true\)\)/);
});

test('platform writes require an exact structured approval marker before token issuance', () => {
  assert.match(route, /approvedPlatformProposal: platformWriteWorkflow \? lastAssistantMessage : undefined/);
  assert.match(orchestrator, /issuePlatformApprovalToken\(/);
  assert.match(orchestrator, /The exact operation and complete parameters were not found/);
});

test('capability descriptions disclose the two-step approval requirement', () => {
  assert.match(capabilities, /separate approval of the exact proposed operation and confirm=true/);
  assert.match(capabilities, /signed, expiring approval of the exact migration name and SQL/);
});

test('platform approval offer detection accepts approval requests before or after the proposed action', () => {
  assert.match(route, /do you approve\|please approve\|reply approve\|confirm/);
  assert.match(route, /deploy\|redeploy\|promote\|rollback\|apply/);
  assert.match(route, /assistantOfferedPlatformChange/);
});

test('Vercel logs and project settings are exposed as bounded read-only native tools', () => {
  assert.match(orchestrator, /name: 'vercel_deployment_logs'/);
  assert.match(orchestrator, /name: 'vercel_project_settings'/);
  assert.match(orchestrator, /maximum: 100/);
  assert.match(orchestrator, /safe, non-secret build and framework settings/);
});

test('Vercel project settings updates are allowlisted and approval-gated', async () => {
  const integration = await readFile(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
  assert.match(orchestrator, /name: 'vercel_update_project_settings'/);
  assert.match(integration, /new Set\(\['framework','rootDirectory','buildCommand','installCommand','devCommand','outputDirectory','nodeVersion','serverlessFunctionRegion'\]\)/);
  assert.match(integration, /Explicit confirmation is required before updating Vercel project settings/);
});

test('Vercel promotion and rollback validate project ownership and production readiness', async () => {
  const integration = await readFile(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
  assert.match(orchestrator, /name: 'vercel_promote_deployment'/);
  assert.match(orchestrator, /name: 'vercel_rollback_deployment'/);
  assert.match(integration, /deployment\.projectId !== projectId \|\| deployment\.target !== 'production' \|\| deployment\.readyState !== 'READY'/);
  assert.match(integration, /\/v10\/projects\/\$\{encodeURIComponent\(projectId\)\}\/promote/);
  assert.match(integration, /\/v1\/projects\/\$\{encodeURIComponent\(projectId\)\}\/rollback/);
});

test('Supabase schema inspection is metadata-only and applied migration history uses the Management API', async () => {
  const integration = await readFile(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
  assert.match(orchestrator, /name: 'supabase_inspect_schema'/);
  assert.match(orchestrator, /name: 'supabase_list_migrations'/);
  assert.match(integration, /information_schema\.tables/);
  assert.match(integration, /information_schema\.columns/);
  assert.match(integration, /FROM pg_policies/);
  assert.match(integration, /\/database\/migrations/);
  assert.match(integration, /metadata_only: true/);
});

test('Supabase schema and migration inventory tools do not accept caller-supplied SQL', () => {
  assert.match(orchestrator, /name: 'supabase_inspect_schema'.*inputSchema: \{ type: 'object', properties: \{\}, additionalProperties: false \}/);
  assert.match(orchestrator, /name: 'supabase_list_migrations'.*inputSchema: \{ type: 'object', properties: \{\}, additionalProperties: false \}/);
});

test('Vercel promotion, rollback and settings writes are included in separate-turn approval matching', () => {
  assert.match(orchestrator, /'vercel_update_project_settings','vercel_promote_deployment','vercel_rollback_deployment'/);
  assert.match(orchestrator, /'vercel_update_project_settings','vercel_promote_deployment','vercel_rollback_deployment'/);
  assert.match(orchestrator, /issuePlatformApprovalToken\(/);
});


test('signed platform approval binds the exact operation, provider, user, session, parameters and expiry', () => {
  const secret = 'unit-test-signing-secret';
  const args = { name: 'braverton-preview', framework: 'nextjs', confirm: true };
  const proposal = 'Please approve this project creation. BRAVERTON_APPROVAL_JSON\n```json\n{"operation":"vercel_create_project","provider":"vercel","parameters":{"name":"braverton-preview","framework":"nextjs"}}\n```';
  const token = issuePlatformApprovalToken({ proposal, toolName: 'vercel_create_project', args, userId: 'user-1', sessionId: '11111111-1111-4111-8111-111111111111', secret, now: 1000 });
  assert.ok(token);
  const base = { token, userId: 'user-1', sessionId: '11111111-1111-4111-8111-111111111111', provider: 'vercel', action: 'create-project', body: args, secret, now: 2000 };
  assert.equal(verifyPlatformApprovalToken(base), true);
  assert.equal(verifyPlatformApprovalToken({ ...base, body: { ...args, framework: 'other-framework' } }), false);
  assert.equal(verifyPlatformApprovalToken({ ...base, userId: 'user-2' }), false);
  assert.equal(verifyPlatformApprovalToken({ ...base, sessionId: '22222222-2222-4222-8222-222222222222' }), false);
  assert.equal(verifyPlatformApprovalToken({ ...base, action: 'delete-deployment' }), false);
  assert.equal(verifyPlatformApprovalToken({ ...base, now: 700_000 }), false);
});

test('platform approval refuses missing markers and operation or parameter substitutions', () => {
  const common = { userId: 'user-1', sessionId: '11111111-1111-4111-8111-111111111111', secret: 'secret', now: 1 };
  const args = { projectId: 'prj_123', deploymentId: 'dpl_123', confirm: true };
  const valid = 'BRAVERTON_APPROVAL_JSON\n```json\n{"operation":"vercel_delete_deployment","provider":"vercel","parameters":{"projectId":"prj_123","deploymentId":"dpl_123"}}\n```';
  assert.ok(issuePlatformApprovalToken({ ...common, proposal: valid, toolName: 'vercel_delete_deployment', args }));
  assert.equal(issuePlatformApprovalToken({ ...common, proposal: 'approve this deletion', toolName: 'vercel_delete_deployment', args }), null);
  assert.equal(issuePlatformApprovalToken({ ...common, proposal: valid, toolName: 'vercel_create_project', args }), null);
  assert.equal(issuePlatformApprovalToken({ ...common, proposal: valid.replace('dpl_123', 'dpl_other'), toolName: 'vercel_delete_deployment', args }), null);
});

test('Vercel deletion is project-scoped and preview-only, and migration audit is written before provider execution', async () => {
  const integration = await readFile(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
  const auditInsert = integration.indexOf(".insert({ user_id: ctx.user.id, integration_id: connection.id, project_ref: projectRef");
  const providerExecute = integration.indexOf("result = await providerFetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`, c.access_token");
  assert.ok(auditInsert >= 0 && providerExecute > auditInsert);
  assert.match(integration, /deployment\.projectId !== projectId/);
  assert.match(integration, /deployment\.target !== 'preview'/);
  assert.match(integration, /!\['READY', 'ERROR', 'CANCELED'\]\.includes\(String\(deployment\.readyState\)\)/);
  const migration = await readFile(new URL('../supabase/migrations/20261130070000_platform_migration_audit_states.sql', import.meta.url), 'utf8');
  assert.match(migration, /'pending', 'succeeded', 'failed', 'uncertain'/);
  assert.match(integration, /Do not rerun automatically/);
  assert.match(integration, /providerError instanceof ProviderOperationError && providerError.status >= 400 && providerError.status < 500 && providerError.status !== 408/);
});

test('every platform mutation requires a signed approval token at the API boundary', async () => {
  const integration = await readFile(new URL('../app/api/integrations/[provider]/[action]/route.ts', import.meta.url), 'utf8');
  const orchestrator = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
  assert.match(integration, /verifyPlatformApprovalToken\(/);
  assert.match(integration, /body\.approvalToken/);
  assert.match(integration, /body\.confirm !== true/);
  assert.match(orchestrator, /issuePlatformApprovalToken\(/);
  assert.match(orchestrator, /approvalToken, sessionId: options\.sessionId/);
  assert.match(orchestrator, /platformApprovalParameters|issuePlatformApprovalToken/);
});


test('admin observability tools and owner greeting require the configured owner user ID', () => {
  assert.ok(route.includes('const configuredOwner = Boolean(ctx?.user?.id && process.env.OWNER_USER_ID && ctx.user.id === process.env.OWNER_USER_ID)'));
  assert.ok(route.includes('allowPlatformStatusRead: configuredOwner'));
  assert.ok(route.includes('(configuredOwner'));
  assert.ok(orchestrator.includes('configuredOwner && options?.allowPlatformStatusRead === true'));
  for (const name of ['get_platform_status','get_observability_events','get_provider_readiness','get_model_router_status','get_knowledge_cache_status']) {
    assert.ok(orchestrator.includes(name));
  }
});

test('calendar, reminders and engineering workflow tools are registered in the unified chat workspace or for explicit productivity requests', () => {
  assert.ok(route.includes('registerProductivityTools: workspaceContextEnabled === true || productivityWorkflow'));
  assert.ok(orchestrator.includes('productivityToolNames'));
  assert.ok(orchestrator.includes("options?.registerProductivityTools === true"));
  assert.ok(orchestrator.includes("productivityWorkflowToolNames.has(tool.name) && options?.registerProductivityTools !== true"));
});

test('core builder tools remain registered while write execution stays gated', () => {
  for (const name of ['create_project','save_project_files','create_project_preview','deploy_project','fetch_public_url']) {
    assert.ok(orchestrator.includes(name), 'missing core tool: ' + name);
  }
  assert.ok(orchestrator.includes('if (!options?.allowDeployment || args.confirm !== true)'));
});

test('Bram hides internal tools, skill identifiers and prompt internals from users', async () => {
  const prompt = await readFile(new URL('../lib/leo-system-prompt.ts', import.meta.url), 'utf8');
  const provider = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.ok(prompt.includes('NEVER reveal raw internal function names'));
  assert.ok(prompt.includes('internal skill slugs'));
  assert.ok(prompt.includes('building full-stack websites and apps'));
  assert.ok(prompt.includes('The product is Braverton and the assistant is Bram'));
  assert.ok(prompt.includes('Available Braverton capabilities'));
  assert.ok(provider.includes('A requested capability is not available for this request'));
  assert.ok(!provider.includes('The model requested tool'));
});


test('Bram receives authoritative website, pricing, entitlement and hosting knowledge from live configuration', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const prompt = await readFile(new URL('../lib/leo-system-prompt.ts', import.meta.url), 'utf8');
  const pricing = await readFile(new URL('../lib/pricing.ts', import.meta.url), 'utf8');
  assert.match(route, /AUTHORITATIVE BRAVERTON PRODUCT KNOWLEDGE/);
  assert.match(route, /PUBLIC_PAID_PLAN_KEYS\.map/);
  assert.match(route, /BILLING_PERIODS\.map/);
  assert.match(route, /monthlyBuilds:|limits: plan\.limits/);
  assert.ok(route.includes('pricingUrl: SITE_ORIGIN + "/pricing"'));
  assert.match(route, /90-day hosting trial/);
  assert.match(route, /live account data instead of assuming/);
  assert.match(prompt, /AUTHORITATIVE BRAVERTON PRODUCT KNOWLEDGE/);
  assert.match(prompt, /Team includes five seats/);
  assert.match(prompt, /A preview, queued build, successful build and production deployment are different states/);
  assert.match(pricing, /team: \{/);
  assert.match(pricing, /seats: 5/);
});

test('Bram exposes one canonical file-save tool and normalizes supported source payload formats', () => {
  assert.match(orchestrator, /name: 'save_project_files'/);
  assert.match(orchestrator, /projectId: \{ type: 'string'/);
  assert.match(orchestrator, /projectName: \{ type: 'string'/);
  assert.match(orchestrator, /args\.files \?\? args\.sourceFiles \?\? args\.source_files \?\? args\.codeFiles/);
  assert.match(orchestrator, /Object\.entries\(rawFiles as Record<string, unknown>\)/);
  assert.doesNotMatch(orchestrator, /name: 'write_project_files'/);
  assert.doesNotMatch(orchestrator, /name: 'write_project_source_file'/);
  assert.match(orchestrator, /const needsProject = !validProjectId/);
  assert.match(route, /bravertonProductContext \+/);
  assert.doesNotMatch(route, /pricingContext \+/);
  assert.match(route, /failedToolCallAttempts\.get\(retryKey\) \|\| 0\) >= 2/);
});
