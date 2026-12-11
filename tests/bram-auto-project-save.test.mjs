import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const toolSource = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chatRoute = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');

test('save_project_files is registered for existing Work-mode edits as well as builds', () => {
  assert.match(toolSource, /const tools: AssistantTool\[\] = localTools\.filter/);\n  assert.match(toolSource, /name: 'save_project_files'/);
  assert.match(chatRoute, /workspaceToolsRequested = Boolean\(ctx && !customAgent &&/);
  assert.match(chatRoute, /allowBuildActions: buildMode/);
});

test('save_project_files accepts a missing/default project ID and creates an owned project first', () => {
  assert.match(toolSource, /name: 'save_project_files'.*required: \['files'\]/s);
  assert.match(toolSource, /const needsProject = !suppliedProjectId \|\| suppliedProjectId\.toLowerCase\(\) === 'default'/);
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
  const saveIndex = toolSource.indexOf('mergeWorkspaceFiles(userId, sourceId, files)', bindingIndex);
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

test('desktop preview can collapse while mobile Chat/Work remains a single active panel', () => {
  assert.match(widget, /previewCollapsed/);
  assert.match(widget, /Collapse project preview/);
  assert.match(widget, /workspaceMode === "work" && !previewCollapsed \? "flex" : "hidden"/);
  assert.match(widget, /workspaceMode === "chat" \? "flex" : "hidden"/);
  assert.match(widget, /const \[mobileSidebarOpen, setMobileSidebarOpen\] = useState\(false\)/);
  assert.match(widget, /mobileSidebarOpen && \(/);
});
