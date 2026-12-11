import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const intent = await readFile(new URL('../lib/agents/workspace-write-intent.ts', import.meta.url), 'utf8');
const tools = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
const buildRoute = await readFile(new URL('../app/api/build-deploy/route.ts', import.meta.url), 'utf8');

test('explicit website build requests activate the existing Leo tool orchestrator from normal chat', () => {
  assert.match(route, /explicitBuildIntent/);
  assert.match(route, /allowBuildActions: buildMode/);
  assert.match(route, /registerWorkspaceTools: true/);
  assert.match(route, /createUserAssistantTools\(ctx\.user\.id, \{\s*request: req,\s*sessionId: typeof session_id === 'string' \? session_id : undefined,\s*requestId: executionId,\s*userMessage: message,\s*allowBuildActions: buildMode/);
  assert.match(route, /requestedProjectType && projectBuilder && !buildMode/);
});

test('Leo build tools create an owned project and persist generated files with path validation', () => {
  assert.match(tools, /name: 'get_project_files'/);
  assert.match(tools, /name: 'get_build_status'/);
  assert.match(tools, /name: 'create_project'/);
  assert.match(tools, /name: 'save_project_files'/);
  assert.match(tools, /create_customer_project/);
  assert.match(tools, /\.eq\('user_id', userId\)/);
  assert.match(tools, /validateIdeFiles\(files\)/);
  assert.match(tools, /files_persisted: false/);
  assert.match(tools, /workspace_created: true/);
  assert.match(tools, /success: true, projectId: sourceId/);
});

test('production deployment tool is only registered for explicit deploy intent and requires verified success', () => {
  assert.match(route, /explicitDeploymentIntent/);
  assert.match(tools, /if \(!options\?\.allowDeployment \|\| args\.confirm !== true\)/);
  assert.match(tools, /if \(options\?\.allowDeployment && options\?\.allowBrowserGame\) buildTools\.push/);
  assert.match(tools, /body\.status !== 'deployed'/);
  assert.match(tools, /body\.liveUrl/);
  assert.match(tools, /idempotency_key: idempotencyKey/);
});

test('Leo deployment reuses the existing authenticated build/deploy route rather than inventing a URL', () => {
  assert.match(tools, /POST as buildDeployPost \} from '@\/app\/api\/build-deploy\/route'/);
  assert.match(tools, /new NextRequest\(new URL\('\/api\/build-deploy'/);
  assert.match(tools, /Project not found in your account/);
  assert.match(tools, /Deployment was not started/);
});

test('existing build/deploy route accepts Leo-chat generated files without skipping authenticated ownership and plan checks', () => {
  assert.match(buildRoute, /const suppliedFilesFromLeoChat = !mcpExternalModel && body\.source === 'leo_chat'/);
  assert.match(buildRoute, /if \(mcpExternalModel \|\| suppliedFilesFromLeoChat\)/);
  assert.match(buildRoute, /\.eq\('owner_user_id', ctx\.user\.id\)/);
  assert.match(buildRoute, /planAllows\(plan, requiredFeature\)/);
  assert.match(buildRoute, /validateGeneratedSite\(\{ files: suppliedMcpFiles \}, false\)/);
});

test('natural-language website requests and short follow-ups stay in the same Bram build workflow', () => {
  assert.match(route, /isExplicitWebsiteBuildRequest/);
  assert.match(intent, /statedNeed/);
  assert.ok(intent.includes('i need|i want|i am looking for'));
  assert.ok(route.includes('hasRecentBuildRequest'));
  assert.ok(route.includes('shortBuildContinuation'));
  assert.ok(route.includes('history.slice(-12)'));
  assert.doesNotMatch(widget, /priorBuildRequest/);
  assert.match(route, /shortBuildContinuation/);
  assert.match(route, /hasRecentBuildRequest/);
});


test('affirmative approval of Bram workspace changes activates the write workflow', () => {
  assert.match(route, /affirmativeBuildContinuation/);
  assert.match(route, /assistantOfferedWorkspaceChange/);
  assert.match(route, /EXISTING WORKSPACE EDIT MODE/);
  assert.match(route, /affirmativeBuildContinuation/);
  assert.doesNotMatch(widget, /do all/);
});

test('Bram replies never render a separate project setup card or navigation CTA', async () => {
  const footer = await readFile(new URL('../components/Footer.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(widget, /projectBuilder|Start project setup/);
  assert.match(widget, /setWorkProject\(boundProject\)/);
  assert.match(widget, /setWorkspaceMode\("work"\)/);
  assert.match(footer, /Bram Workspace/);
  assert.doesNotMatch(footer, /Coda Workspace/);
});

test('authenticated create_project is registered and does not depend on current-message keywords', () => {
  assert.match(tools, /if \(reference\.kind === 'create_project'\) \{\s*if \(!options\?\.request\) return \{ text: 'Project creation requires an authenticated Bram chat request\.'/);
  assert.doesNotMatch(tools, /Project creation is not enabled for this request/);
  assert.doesNotMatch(tools, /Ask Leo to build/);
  assert.doesNotMatch(tools, /allowProjectSave && !options\.allowBrowserGame && tool\.name === 'create_project'/);
});

test('chat returns compact tool statuses and collapses raw list/plan JSON in the feed', () => {
  assert.match(route, /toolStatuses = toolExecutionState\.toolResults\.flatMap/);
  assert.match(route, /Checked existing projects/);
  assert.match(route, /Execution plan recorded/);
  assert.match(widget, /toolStatuses\?: Array/);
  assert.match(widget, /removeRawToolResultJson/);
  assert.match(widget, /<details key=\{`\$\{status\.id\}-\$\{statusIndex\}`\}/);
  assert.match(widget, /✓ \{status\.label\}/);
});
