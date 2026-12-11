import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Bram preview instructions require a working root index.html and compact first version', async () => {
  const [builder, prompt, tools] = await Promise.all([
    read('lib/agents/website-builder.ts'),
    read('lib/leo-system-prompt.ts'),
    read('lib/ai/tool-orchestrator.ts'),
  ]);
  for (const source of [builder, prompt]) {
    assert.match(source, /complete working root-level? `?index\.html/);
    assert.match(source, /Tailwind CSS CDN/);
    assert.match(source, /Lucide icons/);
    assert.match(source, /vanilla JavaScript or Alpine\.js/);
    assert.match(source, /5–8 realistic CBT questions/);
    assert.match(source, /preserve complete Next\.js/i);
  }
  assert.match(tools, /partial \.tsx files alone are not a valid preview bundle/);
});

test('Bram complex builds retain the existing 16,384 output-token budget and provider cap', async () => {
  const [route, provider] = await Promise.all([
    read('app/api/chat/route.ts'),
    read('lib/ai/provider-registry.ts'),
  ]);
  assert.match(route, /maxOutputTokens: buildMode \|\| workspaceWriteRequest \|\| explicitDeploymentIntent \? 16384/);
  assert.match(provider, /Math\.min\(20_000, Math\.trunc\(request\.maxOutputTokens \|\| 1200\)\)/);
});

test('the Braverton motion reference documents all 29 effects and implementation safeguards', async () => {
  const reference = await read('docs/BRAVERTON_MOTION_EFFECTS_REFERENCE.md');
  assert.match(reference, /Reference 1 — 9 Website Effects AI Struggles to Build/);
  assert.match(reference, /Reference 2 — 20 Motion Design Effects/);
  assert.match(reference, /one effect per iteration/);
  assert.match(reference, /prefers-reduced-motion/);
  assert.match(reference, /Three\.js, GSAP, OGL, CSS/);
  assert.match(reference, /mobile\/touch fallback/);
});
