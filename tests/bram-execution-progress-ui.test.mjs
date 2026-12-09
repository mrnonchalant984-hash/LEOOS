import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('workspace Bram requests receive persisted tool lifecycle events without exposing tool arguments', async () => {
  const [route, endpoint, split] = await Promise.all([
    read('../app/api/chat/route.ts'),
    read('../app/api/chat/execution-events/route.ts'),
    read('../components/ide/WorkspaceBuilderSplit.tsx'),
  ]);
  assert.match(route, /recordToolLifecycle\('started', 'running'\)/);
  assert.match(route, /recordToolLifecycle\(toolResult\.isError \? 'failed' : 'completed'/);
  assert.match(route, /metadata: \{ tool_name: toolName,/);
  assert.doesNotMatch(route, /metadata: \{[^}]*toolArgs/);
  assert.match(endpoint, /\.eq\('user_id', auth\.user\.id\)/);
  assert.match(endpoint, /\.eq\('session_id', sessionId\)/);
  assert.match(endpoint, /\.eq\('request_id', requestId\)/);
  assert.match(endpoint, /select\('id,phase,event_type,status,message,created_at'\)/);
  assert.match(split, /api\/chat\/execution-events/);
  assert.match(split, /Live execution events/);
});

test('Bram progress records individual workspace file paths and automatic repair stops after two attempts', async () => {
  const [chat, websiteBuilder, manager, orchestrator] = await Promise.all([
    read('../app/api/chat/route.ts'),
    read('../lib/agents/website-builder.ts'),
    read('../lib/agents/manager.ts'),
    read('../lib/ai/tool-orchestrator.ts'),
  ]);
  assert.match(chat, /toolName === 'write_workspace_source_file'/);
  assert.match(chat, /toolName === 'save_project_files'/);
  assert.match(chat, /toolArguments\.files/);
  assert.match(chat, /file_path: filePath/);
  assert.match(chat, /report_execution_plan/);
  assert.match(chat, /call report_execution_plan first/);
  assert.match(chat, /requiresExecutionPlan && !executionPlanReported/);
  assert.match(chat, /executionPlanReported = true/);
  assert.match(chat, /Plan: ' \+ planSummary/);
  assert.match(chat, /failedProjectBuildAttempts >= 3/);
  assert.match(chat, /countedFailedProjectJobs/);
  assert.match(chat, /two-attempt automatic repair limit/);
  assert.match(websiteBuilder, /at most two automatic repair attempts/);
  assert.match(manager, /no more than two automatic repair attempts/);
  assert.match(orchestrator, /name: 'report_execution_plan'/);
  assert.match(orchestrator, /status: 'plan_recorded'/);
});
