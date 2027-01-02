import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isVerifiedWorkspacePersistence } from '../lib/agents/workspace-save-verification.ts';

const projectId = '7c9f8a32-1b4d-4e2a-9f8c-1234567890ab';

test('a saved project is accepted only with a real project ID and verified file read-back', () => {
  assert.equal(isVerifiedWorkspacePersistence('save_project_files', JSON.stringify({
    success: true,
    projectId,
    persisted: true,
    readback_verified: true,
    files_saved: 3,
    verified_files: ['package.json', 'app/page.tsx', 'app/globals.css'],
  })), true);
});

test('a tool call success without persistence evidence cannot satisfy the build gate', () => {
  for (const payload of [
    { success: true, projectId, files_saved: 3 },
    { success: true, projectId, persisted: true, files_saved: 3, verified_files: ['app/page.tsx'] },
    { success: true, projectId: 'not-a-real-id', persisted: true, readback_verified: true, files_saved: 1, verified_files: ['app/page.tsx'] },
    { success: true, projectId, persisted: true, readback_verified: true, files_saved: 0, verified_files: [] },
  ]) {
    assert.equal(isVerifiedWorkspacePersistence('save_project_files', JSON.stringify(payload)), false);
  }
  assert.equal(isVerifiedWorkspacePersistence('save_project_files', 'not JSON'), false);
});

test('archive-backed edits require the exact path and a verified revision', () => {
  assert.equal(isVerifiedWorkspacePersistence('write_workspace_source_file', JSON.stringify({
    persisted: true, readback_verified: true, verified_path: 'app/page.tsx', revision: 4,
  })), true);
  assert.equal(isVerifiedWorkspacePersistence('write_workspace_source_file', JSON.stringify({
    persisted: true, readback_verified: false, verified_path: 'app/page.tsx', revision: 4,
  })), false);
  assert.equal(isVerifiedWorkspacePersistence('write_workspace_source_file', JSON.stringify({
    persisted: true, readback_verified: true, verified_path: '', revision: 4,
  })), false);
});

test('save_project_files fails as a tool error unless every file is read back', () => {
  const orchestrator = fs.readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
  assert.match(orchestrator, /!saved\.persisted \|\| !saved\.readback_verified/);
  assert.match(orchestrator, /saved\.files_saved !== fileEntries\.length/);
  assert.match(orchestrator, /The workspace did not confirm every saved file/);
  assert.match(orchestrator, /isError: true/);
});

test('chat completion guard consumes the structured persistence verifier', () => {
  const route = fs.readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(route, /isVerifiedWorkspacePersistence\(result\.tool_name, result\.result\)/);
  assert.match(route, /requiredToolSequence: \[/);
  assert.match(route, /fastInitialBuildMode \? \['report_execution_plan', 'create_project', 'save_project_files'\] : buildMode \?/);
  assert.match(route, /allowBuildActions: buildMode \|\| workspaceBuildRequest/);
  assert.match(route, /const workspaceBuildRequest = Boolean\(ctx && !customAgent && requestedProjectType !== null && codeGenerationIntent/);
  assert.match(route, /'report_execution_plan', 'create_project', 'get_workspace_source_manifest'/);
  assert.match(route, /maxToolCalls: fastInitialBuildMode \? 3 : 24/);
  assert.match(route, /'get_project_preview_status', 'run_project_operation', 'get_project_operation_status'/);
  assert.match(route, /'report_execution_plan'/);
  assert.match(route, /'save_project_files'/);
  assert.match(route, /if \(buildMode\) \{\s*const saveProjectFilesTool = available\.tools\.find/);
});

test('initial builds return after verified file persistence without another provider synthesis call', () => {
  const route = fs.readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const provider = fs.readFileSync(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.match(route, /maxToolTurns: fastInitialBuildMode \? 4 : 12/);
  assert.match(route, /skipToolResultSynthesis: fastInitialBuildMode/);
  assert.match(route, /report_execution_plan, then create_project, then save_project_files/);
  assert.match(route, /fastInitialBuildMode \? 'report_execution_plan'/);
  assert.match(route, /completedBuildResult = \{ projectId: sourceId, projectName, savedFiles \}/);
  assert.match(route, /Your MVP files are saved and ready in the Preview tab/);
  assert.match(route, /savedFiles: completedBuildResult\.savedFiles/);
  assert.match(provider, /if \(!finalText && !request\.skipToolResultSynthesis && \(callsMade > 0 \|\| executionState\.toolResults\.length > 0\)\)/);
  assert.match(provider, /if \(!finalText && !request\.skipToolResultSynthesis\)/);
});

test('the workspace binds the saved project and loads its source manifest on save events', () => {
  const widget = fs.readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  assert.match(widget, /setMobileWorkspaceTab\("preview"\)/);
  assert.match(widget, /window\.addEventListener\("bram:workspace-saved", handleWorkspaceSaved\)/);
  assert.match(widget, /setWorkProject\(project\)/);
  assert.match(widget, /\/api\/workspaces\/\$\{encodeURIComponent\(project\.id\)\}\/source/);
});
