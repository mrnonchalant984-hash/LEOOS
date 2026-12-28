import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const route = read('app/api/chat/route.ts');
const tools = read('lib/ai/tool-orchestrator.ts');
const prompt = read('lib/leo-system-prompt.ts');
const intent = read('lib/agents/workspace-write-intent.ts');

test('active projects keep workspace mutation and preview tools registered on follow-up turns', () => {
  assert.match(route, /const hasActiveProject = typeof activeProjectId === 'string' && PROJECT_ID_RE\.test\(activeProjectId\)/);
  assert.match(route, /hasActiveProject \|\| workspaceContextEnabled === true \|\| workspaceMutationIntent \|\| codeSaveFollowUp \|\| buildMode/);
  assert.match(route, /existingSessionMetadata\.projectContext/);
  assert.match(route, /activeProjectId = typeof project_id === 'string'.*sessionProjectId/);
  assert.match(route, /workspaceMutationIntent \|\| \(affirmativeFollowUp && assistantOfferedWorkspaceChange\)/);
  assert.match(route, /registerWorkspaceTools: Boolean\\(hasActiveProject \\|\\| workspaceToolsRequested/);
  assert.match(route, /workspaceToolsRequested = Boolean\(ctx && !customAgent &&/);
  assert.match(route, /if \(buildMode\) \{/);
  assert.match(tools, /const tools: AssistantTool\[\] = localTools\.filter/);
  assert.match(tools, /name: 'save_project_files'/);
  assert.match(tools, /const tools: AssistantTool\[\] = localTools\.filter/);
  assert.match(tools, /name: 'create_project_preview'/);
});

test('workspace source writes automatically queue an isolated preview after read-back verification', () => {
  assert.match(tools, /readBack\.content !== args\.content \|\| readBack\.revision !== result\.revision/);
  assert.ok(tools.includes('preview = await postAsUser(options.request!,'));
  assert.ok(tools.includes('encodeURIComponent(sourceId)') && tools.includes('/preview'));
  assert.match(tools, /readback_verified: true[^\n]*preview/);
});

test('bulk project file saves automatically queue a preview after persistence', () => {
  assert.match(tools, /await mergeWorkspaceFiles\(userId, sourceId, batch\)/);
  assert.match(tools, /await mergeWorkspaceFiles\(userId, sourceId, batch\)[\s\S]{0,5000}\/api\/workspaces\//);
});

test('Bram must use write tools and obey the exact Next.js client directive', () => {
  assert.match(prompt, /NEVER claim a file was updated unless you actually executed the file-write tool in this turn and received a success response/);
  assert.match(prompt, /NEVER dump full source code into chat when updating an active project/);
  assert.match(prompt, /exact directive 'use client';/);
});


test('older website-intake chats recover their owned project binding when session metadata is empty', () => {
  assert.match(route, /from\('bram_website_intakes'\)/);
  assert.match(route, /\.eq\('session_id', session_id\)/);
  assert.match(route, /\.eq\('user_id', ctx\.user\.id\)/);
  assert.match(route, /sessionProjectId \|\| intakeProjectId/);
  assert.match(route, /existingSessionMetadata\.projectContext = \{ projectId: activeProjectId \}/);
});

test('ticket pricing edits and preview queue requests activate workspace write tools', () => {
  assert.match(route, /isExplicitWorkspaceWriteRequest\(message\)/);
  assert.match(route, /workspaceMutationIntent/);
  assert.match(intent, /queue\|refresh\|regenerate/);
  assert.match(intent, /pricing\|checkout\|registration/);
});



test('explicit Cloudflare preview trigger requests force the registered preview creation tool', () => {
  assert.ok(route.includes("const previewCreateWorkflow = Boolean(ctx && !customAgent && hasActiveProject"));
  assert.ok(route.includes("trigger|start|run|refresh|regenerate|build"));
  assert.ok(route.includes("previewCreateWorkflow ? 'create_project_preview'"));
  assert.ok(route.includes("requiredToolName: selectedTool?.name ||"));
  assert.ok(route.includes("previewCreateWorkflow ? 'create_project_preview'"));
  assert.ok(tools.includes("name: 'create_project_preview'"));
});

test('explicit preview status requests force the registered status tool', () => {
  assert.ok(route.includes("const previewStatusWorkflow = Boolean(ctx && !customAgent && hasActiveProject"));
  assert.ok(route.includes("previewStatusWorkflow ? 'get_project_preview_status'"));
  assert.ok(tools.includes("name: 'get_project_preview_status'"));
});


test('preview tools dispatch authenticated POST and GET calls to the workspace preview route', () => {
  assert.ok(tools.includes("Invalid workspace preview path."));
  assert.ok(tools.includes("import('@/app/api/workspaces/[id]/preview/route')"));
  assert.ok(tools.includes('response = await POST(internalRequest, { params: Promise.resolve({ id: match[1] }) })'));
  assert.ok(tools.includes('const previewMatch = url.pathname.match'));
  assert.ok(tools.includes('response = await GET(internalRequest, { params: Promise.resolve({ id: previewMatch[1] }) })'));
});
