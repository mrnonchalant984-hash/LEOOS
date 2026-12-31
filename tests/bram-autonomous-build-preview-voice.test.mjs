import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('new Bram web builds persist through the atomic project-and-files tool', async () => {
  const chat = await read('app/api/chat/route.ts');
  assert.doesNotMatch(chat, /requireWebsiteIntakeTool/);
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(chat, /registerWorkspaceTools: Boolean\(hasActiveProject \|\| workspaceToolsRequested/);
  assert.match(tools, /name: 'save_project_files'/);
  assert.match(chat, /allowProjectSave: Boolean\(projectSaveFollowUp \|\| codeSaveFollowUp \|\| fastInitialBuildMode \|\|/);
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

test('project preview is visible by default beside Bram chat', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /Chat and live preview/);
  assert.ok(widget.includes('mobileWorkspaceTab, setMobileWorkspaceTab'));
  assert.doesNotMatch(widget, /Hide preview|Collapse project preview/);
  assert.ok(widget.includes('lg:flex lg:w-1/2 lg:min-w-[440px] lg:flex-none'));
  assert.ok(widget.includes('mobileWorkspaceTab === "preview"'));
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

test('new website builds use the full bounded engineering workflow instead of the retired one-call shortcut', async () => {
  const chat = await read('app/api/chat/route.ts');
  const prompt = await read('lib/agents/website-builder.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(chat, /const fastInitialBuildMode = false/);
  assert.match(chat, /maxToolTurns: fastInitialBuildMode \? 1 : 12/);
  assert.match(chat, /maxToolCalls: fastInitialBuildMode \? 1 : 24/);
  assert.match(chat, /providerTimeoutMs: 60_000/);
  assert.match(chat, /'save_project_files', 'get_project_preview_status', 'run_project_operation', 'get_project_operation_status'/);
  assert.match(chat, /selectedModel = fastInitialBuildMode \|\| mode === 'deep'[\s\S]{0,180}'google\/gemini-4-hydrogen'/);
  assert.match(prompt, /Target 4–5 meaningful, production-quality source files/);
  assert.match(prompt, /Existing-project edits must first read the owner's current source files/);
  assert.match(prompt, /For every successful source save, automatically invoke the Braverton-managed isolated preview operation/i);
  assert.match(tools, /If files are omitted, the server reads the verified workspace source/);
  assert.doesNotMatch(chat, /FAST INITIAL WEBSITE BUILD OVERRIDE: On this first turn, generate only 2–3 compact MVP source files/);
});
test('stream route rejects project actions that would bypass tool execution', async () => {
  const stream = await read('app/api/chat/stream/route.ts');
  assert.match(stream, /BRAM_TOOL_ROUTE_REQUIRED/);
  assert.match(stream, /isExplicitWebsiteBuildRequest/);
  assert.match(stream, /isExplicitWorkspaceWriteRequest/);
  assert.match(stream, /isExplicitDeploymentRequest/);
});

test('completion claims require server-side tool evidence', async () => {
  const validator = await read('lib/bram/completion-validation.ts');
  const chat = await read('app/api/chat/route.ts');
  assert.match(validator, /evidence: results/);
  assert.match(validator, /rejectedClaims/);
  assert.match(chat, /validateBramCompletionClaims/);
});

test('source persistence queues Cloudflare preview before independent QA and exposes an issued URL immediately', async () => {
  const tools = await read('lib/ai/tool-orchestrator.ts');
  const prompt = await read('lib/agents/website-builder.ts');
  const saveStart = tools.indexOf("if (reference.kind === 'save_project_files')");
  const persisted = tools.indexOf('const fileEntries = Object.entries(files)', saveStart);
  const batchPersisted = tools.indexOf('await mergeWorkspaceFiles(userId, sourceId, batch)', persisted);
  const queued = tools.indexOf('await postAsUser(options.request!, `/api/workspaces/${encodeURIComponent(sourceId)}/preview`, {})', batchPersisted);
  assert.ok(saveStart >= 0 && persisted > saveStart && batchPersisted > persisted, 'source must be persisted in verified batches');
  assert.ok(queued > batchPersisted, 'preview must be queued only after all batches are persisted and verified');
  assert.ok(tools.includes('deployment_url as soon as it exists, regardless of separate QA job status'));
  assert.ok(prompt.includes('Do not wait for separate QA, lint, typecheck, or test jobs before sharing an issued preview URL'));
  assert.match(prompt, /6\. Immediately queue an isolated preview[\s\S]*?7\. Queue available inspect, typecheck, lint, test, and build operations independently/);
});

test('inspection requests use the tool-capable chat route and keep findings when a claim is unsupported', async () => {
  const widget = await read('components/LEOWidget.tsx');
  const stream = await read('app/api/chat/stream/route.ts');
  const validator = await read('lib/bram/completion-validation.ts');
  assert.match(widget, /inspectionIntent =/);
  assert.match(widget, /!inspectionIntent/);
  assert.match(stream, /maxOutputTokens: 3072/);
  assert.match(validator, /supportedSentences/);
  assert.doesNotMatch(validator, /I could not verify that completion claim from actual tool evidence/);
  const chat = await read('app/api/chat/route.ts');
  assert.match(chat, /to: 'VERIFYING'/);
  assert.match(chat, /errorCode: undefined/);
});

test('Bram Voice reports microphone readiness promptly and explains blocked Chrome permissions', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /setVoiceStatus\("Listening"\);\s*setVoiceCaption\("Microphone ready\. Connecting to Bram/);
  assert.match(widget, /Microphone permission is blocked/);
  assert.match(widget, /No microphone was found/);
});

test('Bram response audio exposes playback state and handles long mobile speech in chunks', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /toggleMessageSpeech/);
  assert.match(widget, /synthesis\.cancel\(\)/);
  assert.match(widget, /synthesis\.resume\(\)/);
  assert.match(widget, /lastIndexOf\(" ", 180\)/);
  assert.match(widget, /utterance\.onerror/);
  assert.match(widget, /aria-pressed=\{speakingMessageIndex === i\}/);
});
