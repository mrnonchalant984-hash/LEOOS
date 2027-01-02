import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const widget = readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
const studio = readFileSync(new URL('../app/studio/page.tsx', import.meta.url), 'utf8');

test('Bram keeps Code and Preview inside the same Main Chat project workspace', () => {
  assert.match(widget, /workspacePanelView/);
  assert.match(widget, /setWorkspacePanelView\("preview"\)/);
  assert.match(widget, /setWorkspacePanelView\("code"\)/);
  assert.match(widget, /<BramWorkspacePreview key=\{workProject\.id\} projectId=\{workProject\.id\}/);
});

test('Code view reads and saves actual persisted workspace files', () => {
  assert.match(widget, /openWorkspaceFile\(firstFile\.path\)/);
  assert.match(widget, /workManifest\?\.files\.filter\(file => file\.kind === [\"']text[\"']\)/);
  assert.match(widget, /value=\{workspaceFileContent\}/);
  assert.match(widget, /saveWorkspaceFile\(\)/);
  assert.match(widget, /Source code:/);
});

test('Bram follows persisted project source changes while a build is running', () => {
  assert.match(widget, /While Bram is building, follow the active project's persisted source revisions/);
  assert.match(widget, /window\.setInterval\(\(\) => \{ void refreshSource\(\); \}, 1200\)/);
  assert.match(widget, /if \(editingWorkspaceFile && !workspaceFileDirty && !workspaceFileBusy\)/);
  assert.match(widget, /setWorkspaceFileDirty\(true\)/);
});

test('voice turns remain linked to their transcript, response, and audio playback state', () => {
  assert.match(widget, /voicePlaybackState\?: "preparing" \| "playing" \| "ended" \| "failed"/);
  assert.doesNotMatch(widget, /Transcribing voice message…/);
  assert.doesNotMatch(widget, /Bram is preparing a response…/);
  assert.match(widget, /voiceAwaitingTap/);
  assert.match(widget, /audioBlob\.size < 2048/);
  assert.match(widget, /Tap mic to speak/);
  assert.match(widget, /voicePlaybackTimer\.current = window\.setInterval/);
  assert.match(widget, /context\.currentTime - voicePlaybackStartedAt\.current/);
  assert.match(widget, /updateVoiceMessage\(\{ voicePlaybackState: "playing" \}\)/);
  assert.match(widget, /updateVoiceMessage\(\{ voicePlaybackState: "ended"/);
});

test('multi-image prompts persist separate outputs and render every returned asset', () => {
  const imageService = readFileSync(new URL('../lib/generation/images.ts', import.meta.url), 'utf8');
  const chatRoute = readFileSync(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(imageService, /generateMultipleAndPersistImages/);
  assert.match(imageService, /Math\.min\(4, options\.count\)/);
  assert.match(imageService, /requestKey: `\$\{requestKey\}:\$\{index \+ 1\}`/);
  assert.match(chatRoute, /generatedImages = batch\.results\.map/);
  assert.match(widget, /Array\.isArray\(m\.generatedImages\)/);
  assert.match(widget, /m\.generatedImages\.filter\([\s\S]*?\)\.map\(image/);
});

test('workspace file saves require exact persisted-content read-back', () => {
  assert.match(widget, /generated file was not confirmed by an exact source read-back/);
  assert.match(widget, /saved file could not be confirmed by an exact source read-back/);
  assert.match(widget, /fileReadbackData\.data\?\.content !== workspaceFileContent/);
});

test('the former standalone Studio route redirects into Bram Main Chat', () => {
  assert.match(studio, /redirect\('\/app\?intent=media'\)/);
  assert.doesNotMatch(studio, /StudioWorkspace|<Studio/i);
});

test('Bram model picker exposes branded options without provider identifiers', () => {
  assert.ok(widget.includes('type ModelOption = { id: string; name: string; description: string'));
  assert.ok(widget.includes('modelOptions.find(item => item.id === selectedModel)?.name'));
  const selector = widget.slice(widget.indexOf('leo-model-select') - 300, widget.indexOf('leo-model-select') + 900);
  assert.doesNotMatch(selector, /health_status|item\.provider|item\.model|Gemini|Groq/);
});

test('large project source saves publish successive verified workspace revisions', () => {
  const orchestrator = readFileSync(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
  assert.match(orchestrator, /for \(let offset = 0; offset < fileEntries\.length; offset \+= 8\)/);
  assert.match(orchestrator, /await mergeWorkspaceFiles\(userId, sourceId, batch\)/);
  assert.match(orchestrator, /batchSaved\.readback_verified !== true/);
  assert.match(orchestrator, /preview = await postAsUser/);
  assert.match(orchestrator, /Persist bounded file batches so the Code workspace can observe successive/);
});

test('live Code source polling forwards the signed-in session to the protected workspace API', () => {
  const marker = widget.indexOf("While Bram is building, follow the active project's persisted source revisions");
  assert.notEqual(marker, -1);
  const pollStart = widget.indexOf("const refreshSource = async () => {", marker);
  const pollEnd = widget.indexOf("const timer = window.setInterval", pollStart);
  const poll = widget.slice(pollStart, pollEnd);
  assert.match(poll, /const accessToken = await token\(\)/);
  assert.match(poll, /Authorization: `Bearer \$\{accessToken\}`/);
  assert.match(poll, /fileResponse = await fetch[\s\S]*?Authorization: `Bearer \$\{accessToken\}`/);
  assert.match(poll, /cache: "no-store"/);
});
