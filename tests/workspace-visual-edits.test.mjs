import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVisualEditRule,
  validateVisualEditSelector,
  validateVisualEditStyles,
} from '../lib/workspace-visual-edits.ts';
import { readFile } from 'node:fs/promises';

test('visual edit selectors accept only generated tag, ID, and nth-of-type paths', () => {
  assert.equal(validateVisualEditSelector('html > body > main:nth-of-type(1) > h1'), true);
  assert.equal(validateVisualEditSelector('div#hero > button:nth-of-type(2)'), true);
  assert.equal(validateVisualEditSelector('div:has(script)'), false);
  assert.equal(validateVisualEditSelector('body; background:url(javascript:alert(1))'), false);
  assert.equal(validateVisualEditSelector('div > *'), false);
});

test('visual edit styles allow bounded design properties and reject CSS injection', () => {
  assert.deepEqual(validateVisualEditStyles({ color: '#2563eb', padding: '16px 24px', 'font-family': 'Inter, sans-serif' }), {
    color: '#2563eb', padding: '16px 24px', 'font-family': 'Inter, sans-serif',
  });
  assert.deepEqual(validateVisualEditStyles({
    display: 'flex', 'align-items': 'center', 'justify-content': 'space-between',
    gap: '12px', 'max-width': '1200px', opacity: '0.9', 'object-fit': 'cover',
    'text-transform': 'uppercase', 'border-style': 'solid',
  }), {
    display: 'flex', 'align-items': 'center', 'justify-content': 'space-between',
    gap: '12px', 'max-width': '1200px', opacity: '0.9', 'object-fit': 'cover',
    'text-transform': 'uppercase', 'border-style': 'solid',
  });
  assert.equal(validateVisualEditStyles({ color: 'red; background:url(https://evil.test)' }), null);
  assert.equal(validateVisualEditStyles({ position: 'fixed' }), null);
  assert.equal(validateVisualEditStyles({ padding: 'expression(alert(1))' }), null);
  assert.equal(validateVisualEditStyles({ width: '10px; color:red' }), null);
});

test('visual edit CSS rule is deterministic and marks only validated declarations', () => {
  const rule = buildVisualEditRule('main > h1:nth-of-type(1)', { color: '#fff', padding: '12px' });
  assert.match(rule, /main > h1:nth-of-type\(1\)/);
  assert.match(rule, /color: #fff !important;/);
  assert.match(rule, /padding: 12px !important;/);
  assert.throws(() => buildVisualEditRule('body { color:red }', { color: '#fff' }), /Invalid visual edit selector/);
});

test('visual edit endpoint uses project write access and optimistic revisioned source persistence', async () => {
  const route = await readFile(new URL('../app/api/workspaces/[id]/visual-edits/route.ts', import.meta.url), 'utf8');
  const source = await readFile(new URL('../lib/workspace-source.ts', import.meta.url), 'utf8');
  const bridge = await readFile(new URL('../lib/cloudflare-preview/static-assets.ts', import.meta.url), 'utf8');
  assert.match(route, /getProjectAccess\(auth\.user\.id, auth\.profile, id, 'write'\)/);
  assert.match(route, /mergeWorkspaceFiles\(access\.user_id, id, updates, body\.expected_revision\)/);
  assert.match(source, /expectedRevision !== undefined/);
  assert.match(bridge, /braverton:preview-style/);
  for (const property of ['max-width', 'min-height', 'gap', 'opacity', 'display', 'align-items', 'justify-content', 'object-fit']) assert.ok(bridge.includes("'" + property + "'"));
  const preview = await readFile(new URL('../components/BramWorkspacePreview.tsx', import.meta.url), 'utf8');
  assert.match(preview, /Font size/);
  assert.match(preview, /Text alignment/);
  assert.match(preview, /Layout display/);
  assert.match(preview, /Border radius/);
  assert.match(route, /braverton-visual-edits\.css/);
});
