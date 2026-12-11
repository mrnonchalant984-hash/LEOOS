import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('new Bram web builds persist through the atomic project-and-files tool', async () => {
  const chat = await read('app/api/chat/route.ts');
  assert.doesNotMatch(chat, /requireWebsiteIntakeTool/);
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(chat, /registerWorkspaceTools: true/);
  assert.match(tools, /name: 'save_project_files'/);
  assert.match(chat, /allowProjectSave: Boolean\(projectSaveFollowUp \|\| \(buildMode && requestedProjectType === 'game' && !project_id\)\)/);
});

test('Bram accepts yes only after it explicitly offered production deployment', async () => {
  const chat = await read('app/api/chat/route.ts');
  const voice = await read('app/api/voice/route.ts');
  assert.match(chat, /deploymentApprovalFollowUp = affirmativeFollowUp && assistantOfferedDeployment/);
  assert.match(chat, /isExplicitDeploymentRequest\(message\) \|\| deploymentApprovalFollowUp/);
  assert.match(voice, /approvedDeploymentFollowUp = affirmativeVoiceFollowUp/);
  assert.match(voice, /allowBuildActions: asksBuild \|\| approvedDeploymentFollowUp/);
  assert.match(voice, /allowDeployment: asksDeploy \|\| approvedDeploymentFollowUp/);
});

test('Work-mode preview is hidden until the user explicitly expands it', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /const \[previewCollapsed, setPreviewCollapsed\] = useState\(true\)/);
  assert.match(widget, /workspaceMode === "work" && !previewCollapsed/);
  assert.match(widget, /setPreviewCollapsed\(value => !value\)/);
});

test('website engineering contract requires automatic persistence and verified Cloudflare preview links', async () => {
  const prompt = await read('lib/agents/website-builder.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(prompt, /Never ask the user to say "save"/);
  assert.match(prompt, /for every successful source save, automatically invoke the Braverton-managed isolated preview operation/i);
  assert.match(prompt, /exact HTTPS preview URL supplied by Cloudflare/);
  assert.match(prompt, /Production deployment remains approval-gated/);
  assert.ok(prompt.includes('Do not wait for separate QA, lint, typecheck, or test jobs before sharing an issued preview URL'));
  assert.match(prompt, /Immediately queue an isolated preview after source is saved/);
  assert.match(tools, /deployment_url as soon as it exists, regardless of separate QA job status/);
  assert.match(tools, /await postAsUser\(options\.request!, `\/api\/workspaces\/\$\{encodeURIComponent\(sourceId\)\}\/preview`/);
});

test('source persistence queues Cloudflare preview before independent QA and exposes an issued URL immediately', async () => {
  const tools = await read('lib/ai/tool-orchestrator.ts');
  const prompt = await read('lib/agents/website-builder.ts');
  const saveStart = tools.indexOf("if (reference.kind === 'save_project_files')");
  const persisted = tools.indexOf('const saved = await mergeWorkspaceFiles(userId, sourceId, files)', saveStart);
  const queued = tools.indexOf('await postAsUser(options.request!, `/api/workspaces/${encodeURIComponent(sourceId)}/preview`, {})', persisted);
  assert.ok(saveStart >= 0 && persisted > saveStart, 'source must be persisted first');
  assert.ok(queued > persisted, 'preview must be queued immediately after persistence');
  assert.ok(tools.includes('deployment_url as soon as it exists, regardless of separate QA job status'));
  assert.ok(prompt.includes('Do not wait for separate QA, lint, typecheck, or test jobs before sharing an issued preview URL'));
  assert.match(prompt, /6\. Immediately queue an isolated preview[\s\S]*?7\. Queue available inspect, typecheck, lint, test, and build operations independently/);
});
