import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Bram requires a complete root index.html fallback for instant previews without a valid Next.js app', async () => {
  const builder = await read('lib/agents/website-builder.ts');
  const system = await read('lib/leo-system-prompt.ts');
  const validator = await read('lib/cloudflare-preview/static-assets.ts');
  const previewRoute = await read('app/api/workspaces/[id]/preview/route.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(builder, /complete, self-contained root-level `index\.html`/);
  assert.match(builder, /Tailwind CSS via its CDN/);
  assert.match(builder, /Lucide icons via a browser-compatible CDN or inline SVG/);
  assert.match(builder, /clean embedded vanilla JavaScript/);
  assert.match(builder, /valid complete Next\.js app may remain the primary preview runtime/);
  assert.match(builder, /5–8 realistic questions/);
  assert.match(system, /complete, self-contained root index\.html fallback/);
  assert.match(system, /compact index\.html first/);
  assert.match(validator, /if \(Object\.hasOwn\(files, 'index\.html'\)\)/);
  assert.match(validator, /if \(hasNext && \(\(hasAppPage && hasAppLayout\) \|\| hasPagesIndex\)\)/);
  assert.match(previewRoute, /Add a complete root index\.html/);
  assert.match(tools, /Before calling, ensure the saved source has a complete root index\.html fallback/);
});

test('all Gemini generation paths cap output at the supported 16,384-token ceiling', async () => {
  const provider = await read('lib/ai/provider-registry.ts');
  const chat = await read('app/api/chat/route.ts');
  assert.equal((provider.match(/Math\.min\(16_384, Math\.trunc\(request\.maxOutputTokens \|\| 1200\)\)/g) || []).length, 3);
  assert.match(chat, /maxOutputTokens: buildMode \|\| explicitBuildIntent \|\| workspaceWriteRequest \|\| explicitDeploymentIntent \? 16_384/);
});

test('motion reference library documents all 29 effects and safe implementation rules', async () => {
  const library = await read('docs/BRAVERTON_MOTION_EFFECTS_REFERENCE_LIBRARY.md');
  assert.match(library, /9 Website Effects AI Struggles to Build/);
  assert.match(library, /20 Motion Design Effects/);
  assert.match(library, /Total catalog: 29 distinct effects/);
  assert.match(library, /one effect at a time/);
  assert.match(library, /prefers-reduced-motion/);
  assert.match(library, /Three\.js, GSAP, OGL, CSS/);
});
