import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const widget = readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
const shell = readFileSync(new URL('../components/LEOAppShell.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const mediaRoute = readFileSync(new URL('../app/api/media/[id]/route.ts', import.meta.url), 'utf8');

test('Leo workspace exposes one chat destination with a persistent project preview', () => {
  assert.match(shell, /\/app/);
  assert.doesNotMatch(shell, /aria-label="Workspace mode"/);
  assert.doesNotMatch(shell, /href="\/engineering"[^>]*>Work<\/Link>/);
  assert.match(widget, /Chat and live preview/);
  assert.match(widget, /aria-label="Project preview"/);
});

test('chat scroll follows new content only while pinned and offers jump-to-latest', () => {
  assert.match(widget, /chatPinnedToBottom\.current/);
  assert.match(widget, /scrollHeight - element\.scrollTop - element\.clientHeight/);
  assert.match(widget, /Jump to latest/);
});

test('conversation restoration prefers account state and falls back to local state', () => {
  assert.match(widget, /cache: "no-store"/);
  assert.match(widget, /leo_chat_\$\{chat\.id\}/);
  assert.match(widget, /Showing this device's saved copy/);
});

test('pending images can be replaced or removed before submission', () => {
  assert.match(widget, /Replace/);
  assert.match(widget, /setPendingImages\(current => current\.filter/);
  assert.match(widget, /uploadChatImage\(f, replacingImageId\)/);
  assert.match(widget, /deleteChatImageAsset\(replaceAssetId\)/);
  assert.match(widget, /removePendingChatImage\(image\.assetId\)/);
  assert.match(mediaRoute, /metadata\.chat_image === true/);
  assert.match(mediaRoute, /chat-images\/\$\{user\.user\.id\}\//);
});

test('chat workspace has visible keyboard focus and mobile safe-area treatment', () => {
  assert.match(styles, /\.leo-chat-workspace button:focus-visible/);
  assert.match(styles, /env\(safe-area-inset-bottom/);
  assert.match(styles, /prefers-reduced-motion/);
});

test('project preview stays visible inside the Bram chat workspace beside the conversation', () => {
  assert.match(widget, /flex min-h-0 flex-1 flex-col lg:flex-row/);
  assert.ok(widget.includes('aria-label="Workspace view"'));
  assert.ok(widget.includes('mobileWorkspaceTab === "preview"'));
  assert.match(widget, /BramWorkspacePreview key=\{workProject\.id\} projectId=\{workProject\.id\}/);
  assert.match(widget, /Your preview will appear here/);
  assert.match(widget, /Waiting for project/);
  assert.match(widget, /No project is connected yet · Nothing has been deployed/);
});

test('Bram visual selection is routed into the real project-edit request', () => {
  const preview = readFileSync(new URL('../components/BramWorkspacePreview.tsx', import.meta.url), 'utf8');
  assert.match(preview, /onRequestEdit/);
  assert.match(preview, /Edit the selected element in the real project source files/);
  assert.match(widget, /selected_element: previewElementForRequest/);
  assert.match(widget, /setSelectedPreviewElement\(element\)/);
});

test('Team project source permissions distinguish editors from viewers', async () => {
  const access = readFileSync(new URL('../lib/workspace-access.ts', import.meta.url), 'utf8');
  assert.match(access, /role === 'ADMIN' \|\| role === 'DEVELOPER'/);
  assert.match(access, /read-only for this project/);
});


test('chat refreshes completed idempotent requests instead of replaying them', () => {
  assert.match(widget, /BRAM_REQUEST_ALREADY_COMPLETED/);
  assert.match(widget, /refresh_conversation === true/);
  assert.match(widget, /sessionStorage\.removeItem\(retryStorageKey\)/);
});
