import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const manager = fs.readFileSync(new URL('../lib/agents/manager.ts', import.meta.url), 'utf8');
const tools = fs.readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const workspace = fs.readFileSync(new URL('../lib/workspace-source.ts', import.meta.url), 'utf8');
const mcp = fs.readFileSync(new URL('../app/mcp/route.ts', import.meta.url), 'utf8');
const read = path => fs.promises.readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Bram records only actual server-executed tool outcomes', () => {
  assert.ok(manager.includes('const executedToolCalls: Array'));
  assert.ok(manager.includes('executedToolCalls.push({ name, success: !result.isError'));
  assert.ok(manager.includes('const toolCalls = executedToolCalls'));
  assert.ok(!manager.includes('const toolCalls = outcome.result.toolCalls'));
});

test('Bram cannot complete source-writing tasks without verified file persistence', () => {
  assert.ok(manager.includes('requiresVerifiedFileWrite'));
  assert.ok(manager.includes('hasVerifiedFileWrite'));
  assert.ok(manager.includes('call.success && call.readback_verified'));
  assert.ok(manager.includes('No project file write was independently verified'));
});

test('save_project_files reads each persisted file back before returning success', () => {
  assert.ok(tools.includes('const saved = await mergeWorkspaceFiles(userId, sourceId, files)'));
  assert.ok(workspace.includes('export async function mergeWorkspaceFiles'));
  assert.ok(workspace.includes('const readBack = await readWorkspaceTextFile(userId, projectId, path)'));
  assert.ok(workspace.includes('readBack.content !== expectedContent'));
  assert.ok(workspace.includes('readback_verified: true'));
});

test('workspace source edits also require exact content read-back', () => {
  assert.ok(tools.includes('readBack.content !== args.content'));
  assert.ok(tools.includes('readback_verified: true, verified_path: args.path'));
});

test('MCP project file reads and writes use the same durable workspace archive as Bram', () => {
  assert.ok(mcp.includes('getWorkspaceManifest(userId, projectId)'));
  assert.ok(mcp.includes('readWorkspaceTextFile(userId, projectId, entry.path)'));
  assert.ok(mcp.includes('mergeWorkspaceFiles(userId, projectId, files)'));
});

test('workspace saves merge existing archive and legacy project files instead of replacing them', () => {
  assert.ok(workspace.includes(".from('projects').select('files')"));
  assert.ok(workspace.includes('if (!zip.file(path)) zip.file(path, content)'));
  assert.ok(workspace.includes('zip.file(path, content)'));
  assert.ok(workspace.includes('legacy_mirror_synced'));
});

test('Bram and QA can queue bounded project operations and poll actual runner results', () => {
  assert.ok(tools.includes("name: 'run_project_operation'"));
  assert.ok(tools.includes("name: 'get_project_operation_status'"));
  assert.ok(tools.includes('Poll get_project_operation_status before reporting a result'));
  assert.ok(manager.includes("'test_execute'"));
  assert.ok(manager.includes("toolName === 'run_project_operation'"));
});

test('Bram performs install, preview, and deployment operations inside Braverton', () => {
  const systemPrompt = fs.readFileSync(new URL('../lib/leo-system-prompt.ts', import.meta.url), 'utf8');
  const websiteBuilder = fs.readFileSync(new URL('../lib/agents/website-builder.ts', import.meta.url), 'utf8');
  assert.match(systemPrompt, /Never tell a user to open a terminal, run \"npm install\", \"npm ci\", \"npm run build\"/);
  assert.match(systemPrompt, /queue the Braverton-managed isolated preview/);
  assert.doesNotMatch(systemPrompt, /connect a hosting provider or run the deploy action in your workspace/);
  assert.match(websiteBuilder, /authenticated cloud runner \(run_project_operation\)/);
  assert.match(websiteBuilder, /invoke the Braverton-managed isolated preview operation and poll its status/);
  assert.match(websiteBuilder, /Never ask the user to run \"npm install\"/);
  assert.match(tools, /name: 'create_project_preview'/);
  assert.match(tools, /name: 'build_and_deploy_project'/);
});


test('new website project saves require the real authenticated Supabase intake tool', () => {
  const systemPrompt = fs.readFileSync(new URL('../lib/leo-system-prompt.ts', import.meta.url), 'utf8');
  const chatRoute = fs.readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const intakeRoute = fs.readFileSync(new URL('../app/api/bram/website-intake/route.ts', import.meta.url), 'utf8');
  assert.match(systemPrompt, /NEVER write "\*Attempting to save\.\.\.\*"/);
  assert.match(systemPrompt, /raw success JSON/);
  assert.match(systemPrompt, /fabricated IDs/);
  assert.match(chatRoute, /requireWebsiteIntakeTool/);
  assert.match(chatRoute, /requiredToolName: selectedTool\?\.name \|\|/);\n  for (const toolName of ['web_research', 'save_website_intake', 'create_project_preview', 'get_project_preview_status', 'get_project_integrations']) assert.ok(chatRoute.includes(toolName), `missing required tool ${toolName}`);
  assert.match(tools, /name: 'save_website_intake'/);
  assert.match(tools, /projectName: \{ type: 'string'/);
  assert.match(tools, /architectureSummary: \{ type: 'string'/);
  assert.match(tools, /required: \['projectName','description','pages','architectureSummary'\]/);
  assert.match(tools, /getProfile\(authRequest\)/);
  assert.match(tools, /User is not signed in\. Please sign in to save your project\./);
  assert.match(intakeRoute, /const auth=await getProfile\(req\);if\(!auth\)return json\(\{success:false,error:'You must be signed in to save a project\.'\},401\)/);
  assert.match(intakeRoute, /from\('projects'\)\.select\('id,project_name'\)/);
  assert.match(chatRoute, /session_metadata: \{ projectContext: createdProjectContext \}/);
  assert.match(chatRoute, /projectContext: createdProjectContext/);
});


test('Bram renders the integration card only after a real provider verification detects a missing connection', async () => {
  const route = await read('app/api/chat/route.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  const status = await read('lib/integrations/chat-status.ts');
  const statusRoute = await read('app/api/integrations/chat-status/route.ts');
  const card = await read('components/bram/IntegrationDeploymentCard.tsx');
  const chatUi = await read('components/LEOWidget.tsx');
  const prompt = await read('lib/leo-system-prompt.ts');
  assert.match(route, /integrationStatusWorkflow/);
  assert.match(route, /requiredToolName: selectedTool\?\.name \|\|/);\n  for (const toolName of ['web_research', 'save_website_intake', 'create_project_preview', 'get_project_preview_status', 'get_project_integrations']) assert.ok(route.includes(toolName), `missing required tool ${toolName}`);
  assert.match(route, /payload\.needsConnectionCard === true/);
  assert.match(route, /integrationCard \? \{ integrationCard \} : \{\}/);
  assert.ok(route.includes("(?:[a-zA-Z0-9-]+\\.)*"));
  assert.match(tools, /name: 'get_project_integrations'/);
  assert.match(tools, /reference\.kind === 'get_project_integrations'/);
  assert.match(tools, /getChatIntegrationStatus\(userId, projectId\)/);
  assert.match(status, /getGitHubAppInstallationTokenForId/);
  assert.match(status, /verifyVercelToken\(/);
  assert.match(status, /verifyProviderCredential\('supabase'/);
  assert.match(status, /needsConnectionCard: providers\.some\(provider => !provider\.connected\)/);
  assert.match(status, /canDeploy: githubConnected && vercelConnected/);
  assert.match(statusRoute, /getChatIntegrationStatus\(ctx\.user\.id, projectId\)/);
  assert.match(card, /Connect GitHub/);
  assert.match(card, /Connect Vercel/);
  assert.match(card, /Connect Supabase/);
  assert.match(card, /Deploy Now/);
  assert.match(card, /api\/integrations\/github-app\/start/);
  assert.match(card, /api\/integrations\/oauth\/start/);
  assert.match(card, /api\/integrations\/connections/);
  assert.match(chatUi, /IntegrationDeploymentCard/);
  assert.match(chatUi, /oauthReturn \|\| serverMessages\.some/);
  assert.match(prompt, /only when its result explicitly says needsConnectionCard=true/);
  assert.match(prompt, /If every provider is verified\/available, do not create a new card/);
});

test('OAuth connection callbacks return to Bram chat without exposing provider credentials', async () => {
  const githubStart = await read('app/api/integrations/github-app/start/route.ts');
  const githubCallback = await read('app/api/integrations/github-app/callback/route.ts');
  const oauthStart = await read('app/api/integrations/oauth/start/route.ts');
  const oauthCallback = await read('app/api/integrations/oauth/callback/route.ts');
  assert.match(githubStart, /return_to: returnTo/);
  assert.match(githubCallback, /stateRow\.metadata\?\.return_to === '\/app'/);
  assert.match(oauthStart, /metadata: \{ return_to: returnTo/);
  assert.match(oauthCallback, /stateRow\.metadata\?\.return_to === '\/app'/);
  assert.match(oauthCallback, /sealConnectionConfig\(config\)/);
});


test('explicit website builds create the project workspace and persist source files without a separate save prompt', async () => {
  const route = await read('app/api/chat/route.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  const prompt = await read('lib/leo-system-prompt.ts');
  assert.match(route, /requireWebsiteIntakeTool = Boolean\(buildMode && webProjectRequest && !project_id && !explicitDeploymentIntent\)/);
  assert.match(route, /allowProjectSave: Boolean\(projectSaveFollowUp \|\| \(buildMode && webProjectRequest && !project_id\)\)/);
  assert.match(tools, /if \(!options\.allowProjectSave && \['save_website_intake', 'create_website_from_intake'\]\.includes\(tool\.name\)\) continue/);
  assert.match(tools, /if \(!options\.allowProjectSave && !options\.allowBrowserGame && tool\.name === 'create_project'\) continue/);
  assert.match(prompt, /When a user explicitly asks you to build a new website, web app, or SaaS, immediately create the authenticated, plan-authorized project workspace/);
  assert.match(prompt, /then generate and persist the actual source files using the returned canonical project ID/);
  assert.doesNotMatch(prompt, /Do not persist intake or create the account-scoped project during the initial architecture response/);
});;
