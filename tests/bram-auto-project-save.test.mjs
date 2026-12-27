import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const toolSource = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chatRoute = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');

test('save_project_files is registered for existing Work-mode edits as well as builds', () => {
  assert.match(toolSource, /const tools: AssistantTool\[\] = localTools\.filter/);
  assert.match(toolSource, /name: 'save_project_files'/);
  assert.match(chatRoute, /workspaceToolsRequested = Boolean\(ctx && !customAgent &&/);
  assert.match(chatRoute, /allowBuildActions: buildMode/);
});

test('save_project_files accepts a missing/default project ID and creates an owned project first', () => {
  assert.match(toolSource, /name: 'save_project_files'.*required: \['files'\]/s);
  assert.match(toolSource, /const needsProject = !validProjectId/);
  assert.match(toolSource, /create_customer_project/);
  assert.match(toolSource, /create_project_with_limit_v2/);
  assert.match(toolSource, /p_actor_user_id: userId/);
});

test('file paths are normalized and validated before workspace persistence', () => {
  assert.match(toolSource, /replaceAll\('\\\\', '\/'\)/);
  assert.match(toolSource, /workspace\|project\|project-root\|root/);
  assert.match(toolSource, /normalizeIdePath\(projectRelativePath\)/);
  assert.match(toolSource, /validateIdeFiles\(files\)/);
  assert.match(toolSource, /Object\.prototype\.hasOwnProperty\.call\(files, safePath\)/);
});

test('create_project binds its workspace and never claims empty starter files were persisted', () => {
  assert.match(toolSource, /const projectContext = \{ projectId: project\.id, projectName: name, websiteProjectId: websiteId \}/);
  assert.match(toolSource, /files_persisted: false/);
  assert.match(toolSource, /workspace_created: true/);
  assert.match(toolSource, /activeContext\.projectId/);
});

test('the active chat session is bound before source files are merged', () => {
  const bindingIndex = toolSource.indexOf('sessionMetadata = { ...existingMetadata, projectContext }');
  const saveIndex = toolSource.indexOf('await mergeWorkspaceFiles(userId, sourceId, batch)', bindingIndex);
  assert.ok(bindingIndex > 0, 'project context must be written to chats_v2');
  assert.ok(saveIndex > bindingIndex, 'file merge must happen after session binding');
  assert.match(toolSource, /session_id: sessionId/);
});

test('the saved project ID is returned in structured output and propagated to chat state', () => {
  assert.match(toolSource, /success: true, projectId: sourceId, projectName, projectContext/);
  assert.match(chatRoute, /payload\.success === true && typeof payload\.projectId === 'string'/);
  assert.match(chatRoute, /createdProjectContext = \{ projectId: sourceId, projectName/);
  assert.match(widget, /d\.projectContext\.projectId/);
});

test('desktop preview remains visible beside the single chat surface', () => {
  assert.match(widget, /Chat and live preview/);
  assert.doesNotMatch(widget, /aria-label="Workspace mode"/);
  assert.doesNotMatch(widget, /Collapse project preview/);
  assert.ok(widget.includes('lg:flex lg:w-1/2 lg:min-w-[440px] lg:flex-none'));
  assert.ok(widget.includes('mobileWorkspaceTab === "chat"'));
  assert.ok(widget.includes('mobileWorkspaceTab === "preview"'));
  assert.ok(widget.includes('aria-label="Workspace view"'));
  assert.match(widget, /const \[mobileSidebarOpen, setMobileSidebarOpen\] = useState\(false\)/);
  assert.match(widget, /mobileSidebarOpen && \(/);
});
