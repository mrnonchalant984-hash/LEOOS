import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Bram composer offers a searchable, touch-scrollable slash skill picker', async () => {
  const composer = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  const picker = await readFile(new URL('../components/skills/SkillSlashPicker.tsx', import.meta.url), 'utf8');
  assert.match(composer, /SkillSlashPicker/);
  assert.match(composer, /setSkillSlashOpen\(Boolean\(slash\)\)/);
  assert.match(composer, /event\.key === "Escape"/);
  assert.match(picker, /fetch\("\/api\/skills"/);
  assert.match(picker, /overflow-y-auto overscroll-contain/);
  assert.match(picker, /slice\(0, 8\)/);
  assert.match(picker, /skill\.enabled/);
});

test('slash skill commands explicitly request the server-side load_skill tool', async () => {
  const composer = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const orchestrator = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
  assert.match(composer, /load_skill with name/);
  assert.match(route, /Available skills \(metadata only; instructions load on demand\)/);
  assert.doesNotMatch(route, /Available Leo Skills|Available skills \\(metadata only/);
  assert.match(orchestrator, /name: 'load_skill'/);
  assert.match(orchestrator, /loadSkill\(String\(args\.name/);
});
