import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const widget = readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
const studio = readFileSync(new URL('../app/studio/page.tsx', import.meta.url), 'utf8');

test('Bram keeps Code and Preview inside the same Main Chat project workspace', () => {
  assert.match(widget, /workspacePanelView/);
  assert.match(widget, /setWorkspacePanelView\("preview"\)/);
  assert.match(widget, /setWorkspacePanelView\("code"\)/);
  assert.match(widget, /<BramWorkspacePreview projectId=\{workProject\.id\}/);
});

test('Code view reads and saves actual persisted workspace files', () => {
  assert.match(widget, /openWorkspaceFile\(firstFile\.path\)/);
  assert.match(widget, /workManifest\?\.files\.filter\(file => file\.kind === 'text'\)/);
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
  assert.match(widget, /Transcribing voice message…/);
  assert.match(widget, /Bram is preparing a response…/);
  assert.match(widget, /playback\.ontimeupdate/);
  assert.match(widget, /updateVoiceMessage\(\{ voicePlaybackState: "playing" \}\)/);
  assert.match(widget, /updateVoiceMessage\(\{ voicePlaybackState: "ended"/);
});

test('the former standalone Studio route redirects into Bram Main Chat', () => {
  assert.match(studio, /redirect\('\/app\?intent=media'\)/);
  assert.doesNotMatch(studio, /StudioWorkspace|<Studio/i);
});
