import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Bram Work mode keeps the chat and sandboxed project preview in one responsive workspace', async () => {
  const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  const preview = await readFile(new URL('../components/BramWorkspacePreview.tsx', import.meta.url), 'utf8');

  assert.match(widget, /BramWorkspacePreview key=\{workProject\.id\} projectId=\{workProject\.id\}/);
  assert.match(widget, /lg:flex-row/);
  assert.ok(widget.includes('mobileWorkspaceTab === "chat"'));
  assert.ok(widget.includes('mobileWorkspaceTab === "preview"'));
  assert.match(preview, /sandbox="allow-scripts allow-forms"/);
  assert.doesNotMatch(preview, /sandbox=["'][^"']*allow-same-origin/);
  assert.match(preview, /Next\.js builds deployed as isolated Cloudflare Workers/);
  assert.match(preview, /runtime bindings and staging verification/);
  assert.doesNotMatch(preview, /dynamic Next\.js\/server runtime is not yet enabled/);
});

test('Bram project collections are keyed by project ID instead of clearing state in an effect', async () => {
  const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');

  assert.match(widget, /projectResources, setProjectResources\] = useState<\{ projectId: string;/);
  assert.match(widget, /projectChecklist, setProjectChecklist\] = useState<\{ projectId: string;/);
  assert.doesNotMatch(widget, /setProjectResources\(\[\]\)/);
  const newChat = widget.slice(widget.indexOf('async function startNewChat'), widget.indexOf('async function token'));
  assert.match(newChat, /setProjectChecklist\(null\)/);
  assert.match(widget, /activeProjectResources = projectResources && workProject && projectResources\.projectId === workProject\.id/);
});

test('workspace preview exposes project-scoped browser test and screenshot history', async () => {
  const preview = await readFile(new URL('../components/BramWorkspacePreview.tsx', import.meta.url), 'utf8');
  assert.match(preview, /Browser test history/);
  assert.match(preview, /\/api\/runtime\/jobs\?limit=30/);
  assert.match(preview, /project_id=\$\{encodeURIComponent\(projectId\)\}/);
  assert.match(preview, /Open screenshot evidence/);
  assert.match(preview, /assertions\.passed/);
  assert.match(preview, /row\.steps\.slice\(0, 4\)/);
});

test('workspace visual style controls preview immediately and save revisioned CSS source', async () => {
  const preview = await readFile(new URL('../components/BramWorkspacePreview.tsx', import.meta.url), 'utf8');
  assert.match(preview, /braverton:preview-style/);
  assert.match(preview, /saveVisualStyle\('color', editColor\)/);
  assert.match(preview, /saveVisualStyle\('padding', editPadding\)/);
  assert.match(preview, /saveVisualStyle\('font-family', editFont\)/);
  assert.match(preview, /\/visual-edits/);
  assert.match(preview, /expected_revision/);
  const route = await readFile(new URL('../app/api/workspaces/[id]/visual-edits/route.ts', import.meta.url), 'utf8');
  assert.match(preview, /bram:workspace-saved/);
  assert.match(route, /preview_refresh_required/);
});
