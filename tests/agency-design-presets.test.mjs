import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = (path) => readFile(new URL(`../${path.replace(/^\.\//, '')}`, import.meta.url), 'utf8');

test('Braverton host and isolated Next.js previews provide motion and icon dependencies', async () => {
  const pkg = JSON.parse(await read('../package.json'));
  const worker = await read('../scripts/cloudflare-preview-worker.mjs');

  assert.ok(pkg.dependencies['framer-motion']);
  assert.ok(pkg.dependencies['lucide-react']);
  assert.match(worker, /packageJson\.dependencies\['framer-motion'\]/);
  assert.match(worker, /packageJson\.dependencies\['lucide-react'\]/);
  assert.match(worker, /npm install/);
});

test('composer sends the selected preset to streamed and tool-enabled Bram requests', async () => {
  const widget = await read('components/LEOWidget.tsx');
  const streamRoute = await read('app/api/chat/stream/route.ts');
  const chatRoute = await read('app/api/chat/route.ts');

  assert.match(widget, /useState<DesignPresetId>\("dark-obsidian"\)/);
  assert.match(widget, /<StylePresetSelector value={designPreset} onChange={setDesignPreset}/);
  assert.match(widget, /design_preset: designPreset/);
  assert.match(streamRoute, /isDesignPresetId\(body\.design_preset\)/);
  assert.match(streamRoute, /getLeoSystemPrompt\(designPreset\)/);
  assert.match(chatRoute, /isDesignPresetId\(requestedDesignPreset\)/);
  assert.match(chatRoute, /getLeoSystemPrompt\(designPreset\)/);
});

test('agency prompt defines high-craft design, accessibility and Paystack safety', async () => {
  const prompt = await read('lib/leo-system-prompt.ts');
  const presets = await read('lib/design-presets.ts');

  for (const phrase of [
    'Never default to generic templates',
    'text-4xl sm:text-6xl',
    'tracking-widest',
    '#09090B',
    '#FAFAFA',
    'viewport={{ once: true }}',
    'prefers-reduced-motion',
    'Paystack',
    'Never expose secret keys',
  ]) assert.ok(prompt.includes(phrase), `Missing agency design rule: ${phrase}`);

  for (const id of ['dark-obsidian', 'editorial-light', 'bold-agency-motion']) {
    assert.ok(presets.includes(`"${id}"`), `Missing design preset: ${id}`);
  }
});

test('preview theme helpers are self-contained and generated-project guidance avoids host imports', async () => {
  const wrapper = await read('components/preview/PreviewThemeWrapper.tsx');
  const builder = await read('lib/agents/website-builder.ts');

  for (const helper of ['PreviewThemeWrapper', 'PreviewSection', 'BentoGrid', 'GlassSurface', 'Reveal', 'StaggerGroup']) {
    assert.ok(wrapper.includes(`function ${helper}`), `Missing helper: ${helper}`);
  }
  assert.match(wrapper, /useReducedMotion/);
  assert.match(wrapper, /viewport=\{\{ once: true/);
  assert.match(wrapper, /isLight = preset === "editorial-light"/);
  assert.match(wrapper, /data-braverton-theme/);
  assert.match(builder, /isolated preview workers cannot resolve host-only source paths/);
  assert.match(builder, /components\/preview\/PreviewThemeWrapper\.tsx/);
});
