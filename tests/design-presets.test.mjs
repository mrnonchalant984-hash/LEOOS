import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DESIGN_PRESETS, buildDesignPresetPrompt, getDesignPreset, isDesignPresetId } from "../lib/design-presets.ts";

test("all agency design presets expose distinct labels and token palettes", () => {
  assert.deepEqual(Object.keys(DESIGN_PRESETS), ["dark-obsidian", "editorial-light", "bold-agency-motion"]);
  assert.equal(new Set(Object.values(DESIGN_PRESETS).map((preset) => preset.label)).size, 3);
  assert.equal(DESIGN_PRESETS["dark-obsidian"].tokens.background, "#09090B");
  assert.equal(DESIGN_PRESETS["editorial-light"].tokens.background, "#FAFAFA");
  assert.equal(DESIGN_PRESETS["bold-agency-motion"].tokens.accent, "#D9FF3F");
});

test("preset validation rejects arbitrary client-supplied values and safely defaults", () => {
  assert.equal(isDesignPresetId("editorial-light"), true);
  assert.equal(isDesignPresetId("custom-prompt-injection"), false);
  assert.equal(getDesignPreset("custom-prompt-injection").id, "dark-obsidian");
});

test("preset prompt includes the selected art direction and design tokens", () => {
  const prompt = buildDesignPresetPrompt("editorial-light");
  assert.match(prompt, /Editorial Light/);
  assert.match(prompt, /#FAFAFA/);
  assert.match(prompt, /#2563EB/);
});

test("Bram composer sends the selected preset through both chat transports", async () => {
  const composer = await readFile(new URL("../components/LEOWidget.tsx", import.meta.url), "utf8");
  const streamRoute = await readFile(new URL("../app/api/chat/stream/route.ts", import.meta.url), "utf8");
  const chatRoute = await readFile(new URL("../app/api/chat/route.ts", import.meta.url), "utf8");
  assert.match(composer, /<StylePresetSelector/);
  assert.equal((composer.match(/design_preset: designPreset/g) || []).length, 2);
  assert.match(streamRoute, /isDesignPresetId\(body\.design_preset\)/);
  assert.match(streamRoute, /getLeoSystemPrompt\(designPreset\)/);
  assert.match(chatRoute, /isDesignPresetId\(requestedDesignPreset\)/);
  assert.match(chatRoute, /getLeoSystemPrompt\(designPreset\)/);
});

test("agency design defaults and generated preview dependency contract are present", async () => {
  const prompt = await readFile(new URL("../lib/leo-system-prompt.ts", import.meta.url), "utf8");
  const builder = await readFile(new URL("../lib/agents/website-builder.ts", import.meta.url), "utf8");
  const wrapper = await readFile(new URL("../components/preview/PreviewThemeWrapper.tsx", import.meta.url), "utf8");
  const previewWorker = await readFile(new URL("../scripts/cloudflare-preview-worker.mjs", import.meta.url), "utf8");
  assert.match(prompt, /BRAM_AGENCY_DESIGN_RULES/);
  assert.match(prompt, /Paystack-ready/);
  assert.match(builder, /framer-motion \^11\.18\.2/);
  assert.match(builder, /lucide-react \^0\.468\.0/);
  assert.match(wrapper, /viewport=\{\{ once: true/);
  assert.match(wrapper, /bg-white\/\[0\.03\]/);\n  assert.match(wrapper, /backdrop-blur-md/);
  assert.ok(previewWorker.includes("packageJson.dependencies['framer-motion'] = '^11.18.2'"));
  assert.ok(previewWorker.includes("packageJson.dependencies['lucide-react'] = '^0.468.0'"));
});


test("workspace builder exposes the style selector and sends the selected preset to Bram", async () => {
  const builder = await readFile(new URL("../components/ide/WorkspaceBuilderSplit.tsx", import.meta.url), "utf8");
  assert.match(builder, /StylePresetSelector/);
  assert.match(builder, /design_preset:designPreset/);
  assert.match(builder, /\[busy,projectId,designPreset\]/);
});

test("preview theme helpers adapt surfaces to the selected preset and support staggered motion", async () => {
  const wrapper = await readFile(new URL("../components/preview/PreviewThemeWrapper.tsx", import.meta.url), "utf8");
  assert.match(wrapper, /PreviewDesignContext\.Provider/);
  assert.match(wrapper, /JetBrains Mono/);
  assert.match(wrapper, /color-mix\(in srgb/);
  assert.match(wrapper, /export function StaggerGroup/);
  assert.match(wrapper, /staggerChildren/);
  assert.match(wrapper, /useReducedMotion/);
});
