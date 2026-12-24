import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
async function source(path) { return readFile(new URL(path, root), 'utf8'); }

test('Leo chat enables project creation and generation only for explicit build requests', async () => {
  const chat = await source('app/api/chat/route.ts');
  assert.match(chat, /const buildMode = Boolean\(ctx && explicitBuildIntent && !customAgent\)/);
  assert.match(chat, /allowBuildActions: buildMode/);
  assert.match(chat, /allowDeployment: explicitDeploymentIntent/);
  assert.match(chat, /allowRepositoryWrites: repositoryWriteWorkflow/);
});

test('project creation, file writes, and deployment tools are gated by explicit request state', async () => {
  const tools = await source('lib/ai/tool-orchestrator.ts');
  assert.match(tools, /if \(options\?\.allowBuildActions\)/);
  assert.match(tools, /name: 'save_project_files'/);
  assert.match(tools, /name: 'build_and_deploy_project'/);
  assert.match(tools, /eq\('user_id', userId\)/);
  assert.match(tools, /options\.allowDeployment/);
});

test('chat deployment reuses existing build-deploy checks with the saved generated files', async () => {
  const tools = await source('lib/ai/tool-orchestrator.ts');
  const route = await source('app/api/build-deploy/route.ts');
  assert.match(tools, /source: 'leo_chat'/);
  assert.match(tools, /generated_files: files/);
  assert.match(route, /body\.source === 'leo_chat'/);
  assert.match(route, /validateGeneratedSite/);
  assert.match(route, /resolveVerifiedVercelMainUrl/);
});

test('Bram build tools are registered with project creation, source writes, research and explicit deployment gates', async () => {
  const registry = await source('lib/agents/registry.ts');
  const manager = await source('lib/agents/manager.ts');
  assert.match(registry, /\['bram','Bram'.*'file_write'.*'website_builder'.*'deployment'.*'web_search'/);
  assert.match(manager, /permissions\.has\('website_builder'\)/);
  assert.match(manager, /permissions\.has\('file_write'\)/);
  assert.match(manager, /permissions\.has\('deployment'\) && EXPLICIT_DEPLOYMENT_REQUEST/);
});

test('Bram never fabricates build progress, identifiers, or deployment state', async () => {
  const prompt = await source('lib/leo-system-prompt.ts');
  assert.match(prompt, /Never simulate, roleplay, fabricate, or imply build\/deployment logs/);
  assert.match(prompt, /Never invent Build IDs, job IDs, deployment IDs/);
  assert.match(prompt, /For an explicit deployment request, use the available authenticated deployment tool/);
  assert.match(prompt, /NEVER write.*raw success JSON/s);
  assert.match(prompt, /only when its result explicitly says needsConnectionCard=true/);
  assert.doesNotMatch(prompt, /Deployment is not triggered yet—connect a hosting provider or run the deploy action in your workspace\./);
  assert.match(prompt, /Only share deployment URLs, build IDs, or job IDs verbatim from the current verified backend tool result/);
});

test('Bram project IDs distinguish source projects from linked website build records', async () => {
  const tools = await source('lib/ai/tool-orchestrator.ts');
  assert.match(tools, /resolveSourceProjectId/);
  assert.match(tools, /source_project_id: project\.id/);
  assert.match(tools, /website_project_id: websiteId/);
  assert.match(tools, /mergeWorkspaceFiles\(userId, sourceId, batch\)/);
  assert.match(tools, /restorable_revision_created: true/);
  assert.match(tools, /reference\.kind === 'get_project_status'/);
});

test('Bram chat authorizes shared Team workspaces through role-aware workspace access', async () => {
  const chat = await source('app/api/chat/route.ts');
  assert.match(chat, /requireWorkspaceAccess\(ctx\.user\.id, project_id, false\)/);
  assert.doesNotMatch(chat, /\.eq\("id", project_id\)\.eq\("user_id", ctx\.user\.id\)/);
});

test('browser game publication uses its separately authorized static-game adapter', async () => {
  const tools = await source('lib/ai/tool-orchestrator.ts');
  assert.match(tools, /name: 'publish_browser_game'/);
  assert.match(tools, /options\?\.allowDeployment && options\?\.allowBrowserGame/);
  assert.match(tools, /reference\.kind === 'publish_browser_game'/);
});

test('Bram cannot claim a project save without a successful save_website_intake result', async () => {
  const prompt = await source('lib/leo-system-prompt.ts');
  const chat = await source('app/api/chat/route.ts');
  const widget = await source('components/LEOWidget.tsx');
  assert.match(prompt, /NEVER tell the user a project, brief, or workspace has been saved or created unless you actually invoked save_website_intake in this turn/);
  assert.match(prompt, /An intake\/brief row alone is not a project workspace/);
  assert.match(chat, /payload\.success === true && typeof payload\.projectId === 'string'/);
  assert.match(chat, /createdProjectContext/);
  assert.match(widget, /setWorkProject\(boundProject\)/);
  assert.doesNotMatch(widget, /Open Workspace/);
  assert.match(widget, /Project linked/);
});
test('Bram can persist code it generated in chat when the user explicitly asks to save it', async () => {
  const chat = await source('app/api/chat/route.ts');
  const tools = await source('lib/ai/tool-orchestrator.ts');
  assert.match(chat, /const codeSaveFollowUp = Boolean/);
  assert.match(chat, /allowProjectSave: Boolean\(projectSaveFollowUp \|\| codeSaveFollowUp/);
  assert.match(chat, /CODE SAVE FOLLOW-UP/);
  assert.match(chat, /codeSaveFollowUp \? \['save_project_files'\] : undefined/);
  assert.match(tools, /!options\?\.allowBuildActions && !options\?\.allowProjectSave/);
  assert.match(tools, /projectType: \{ type: 'string', enum: \['website', 'web_app', 'saas'\]/);
});
