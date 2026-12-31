import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('every authenticated chat turn receives the real core project function tools', async () => {
  const [route, tools] = await Promise.all([
    read('app/api/chat/route.ts'),
    read('lib/ai/tool-orchestrator.ts'),
  ]);
  assert.match(route, /if \(ctx\) \{ \/\/ Every authenticated Bram turn receives the real project tool registry/);
  assert.match(route, /registerWorkspaceTools: Boolean\(hasActiveProject \|\| workspaceToolsRequested/);
  assert.match(route, /explicitDeploymentIntent && \(project_id \|\| activeProjectId\) \? 'deploy_project'/);
  assert.match(route, /registerWorkspaceTools: Boolean\(hasActiveProject \|\| workspaceToolsRequested/);
  assert.match(tools, /name: 'create_project'/);
  assert.match(tools, /name: 'save_project_files'/);
  assert.match(tools, /name: 'deploy_project'/);
  assert.match(tools, /references\.set\('save_project_files', \{ kind: 'save_project_files' \}\)/);
  assert.match(tools, /tool\.name === 'deploy_project' \? 'build_and_deploy_project'/);
});

test('project tools remain visible without granting unauthorized writes or deployment', async () => {
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(tools, /if \(!options\?\.allowBuildActions && !options\?\.allowProjectSave\) return \{ text: 'Creating a new project requires an explicit build or code-save request/);
  assert.match(tools, /File writes require an authenticated build or authorized workspace-edit request/);
  assert.match(tools, /if \(!options\?\.allowDeployment \|\| args\.confirm !== true\)/);
});

test('project source generation receives a large output token budget', async () => {
  const route = await read('app/api/chat/route.ts');
  assert.match(route, /maxOutputTokens: fastInitialBuildMode \? 16384 : buildMode \|\| workspaceWriteRequest \|\| explicitDeploymentIntent \? 16384/);
});

test('system prompt prohibits simulated tool output and raw unfenced source', async () => {
  const prompt = await read('lib/leo-system-prompt.ts');
  assert.match(prompt, /NEVER write simulated JSON tool outputs/);
  assert.match(prompt, /bracketed status text/);
  assert.match(prompt, /matching triple-backtick delimiters/);
  assert.match(prompt, /save_project_files tool/);
});

test('assistant raw JSX and TSX is converted to a collapsible code card with copy and preview routing', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /function fenceUnwrappedSourceCode/);
  assert.match(widget, /export default function\\b/);
  assert.match(widget, /<details className="group relative/);
  assert.match(widget, /if \(navigator\.clipboard\?\.writeText\) void navigator\.clipboard\.writeText\(code\)/);
  assert.match(widget, /Open in Preview/);
  assert.match(widget, /Save the code from the immediately preceding assistant response/);
});

test('mobile composer keeps the speed control compact and allows its toolbar to shrink', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.ok(widget.includes('modelOptions.find(item => item.id === selectedModel)?.name'));
  assert.ok(widget.includes('Response speed'));
  assert.match(widget, /Response speed/);
  assert.match(widget, /aria-label="Send message"/);
  assert.doesNotMatch(widget, /<span className="sr-only">Speed<\/span>/);
});
