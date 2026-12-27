import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const ui=await readFile(new URL('../components/LEOWidget.tsx',import.meta.url),'utf8');
const shell=await readFile(new URL('../components/LEOAppShell.tsx',import.meta.url),'utf8');
const api=await readFile(new URL('../app/api/chat/route.ts',import.meta.url),'utf8');
test('Bram has one chat surface and a persistent preview instead of a separate Work mode',()=>{
 assert.match(ui,/Chat and live preview/);
 assert.doesNotMatch(ui,/aria-label="Workspace mode"/);
 assert.doesNotMatch(shell,/aria-label="Workspace mode"/);
 assert.doesNotMatch(shell,/href="\/engineering"[^>]*>Work<\/Link>/);
 assert.ok(ui.includes('lg:flex lg:w-1/2 lg:min-w-[440px] lg:flex-none'));
 assert.ok(ui.includes('mobileWorkspaceTab === "chat"'));
 assert.ok(ui.includes('mobileWorkspaceTab === "preview"'));
});
test('the unified chat sends workspace context without exposing a mode switch',()=>{
 assert.match(ui,/workspace_context: true/);
 assert.match(api,/workspace_context: requestedWorkspaceContext/);
 assert.match(api,/workspaceContextEnabled/);
 assert.doesNotMatch(api,/requestedWorkMode/);
 assert.match(api,/UNIFIED CHAT WORKSPACE/);
});
test('unified chat retains document and image attachments',()=>{
 assert.match(ui,/document_asset_ids: attachedDocuments\.map/);
 assert.match(ui,/image_asset_ids: attachedImages\.map/);
});
