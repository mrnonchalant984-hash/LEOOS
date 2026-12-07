export const DESIGN_PRESETS = {
  "dark-obsidian": {
    id: "dark-obsidian",
    label: "Dark Obsidian SaaS",
    description: "Premium dark SaaS, cinematic depth and restrained electric accents.",
    tokens: { background: "#09090B", foreground: "#FAFAFA", surface: "#111114", surfaceElevated: "#18181B", border: "rgba(255,255,255,0.10)", muted: "#A1A1AA", accent: "#8B5CF6", radius: "1rem", font: "Inter", mono: "JetBrains Mono" },
    instructions: "Use #09090B, layered near-black surfaces, restrained violet #8B5CF6, hairline white/10 borders, selective backdrop blur, radial ambient lighting, generous whitespace and asymmetric Bento compositions.",
  },
  "editorial-light": {
    id: "editorial-light",
    label: "Editorial Light",
    description: "Refined editorial layouts, warm whites and confident typography.",
    tokens: { background: "#FAFAFA", foreground: "#18181B", surface: "#FFFFFF", surfaceElevated: "#F4F4F5", border: "#E4E4E7", muted: "#71717A", accent: "#2563EB", radius: "0.75rem", font: "Plus Jakarta Sans", mono: "JetBrains Mono" },
    instructions: "Use #FAFAFA and white surfaces, charcoal typography, one confident blue accent, editorial spacing, deliberate type hierarchy, asymmetry and restrained borders.",
  },
  "bold-agency-motion": {
    id: "bold-agency-motion",
    label: "Bold Agency Motion",
    description: "Expressive agency websites with cinematic motion and oversized typography.",
    tokens: { background: "#080808", foreground: "#FFFFFF", surface: "#141414", surfaceElevated: "#202020", border: "rgba(255,255,255,0.12)", muted: "#A3A3A3", accent: "#D9FF3F", radius: "1.25rem", font: "Plus Jakarta Sans", mono: "JetBrains Mono" },
    instructions: "Use expressive oversized typography, strong contrast, restrained acid-lime #D9FF3F accents, asymmetric compositions, immersive hero sections and purposeful accessible motion.",
  },
} as const;

export type DesignPresetId = keyof typeof DESIGN_PRESETS;

export function isDesignPresetId(value: unknown): value is DesignPresetId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(DESIGN_PRESETS, value);
}

export function getDesignPreset(id?: unknown) {
  return isDesignPresetId(id) ? DESIGN_PRESETS[id] : DESIGN_PRESETS["dark-obsidian"];
}

export function buildDesignPresetPrompt(id?: unknown) {
  const preset = getDesignPreset(id);
  return `SELECTED BRAVERTON DESIGN PRESET: ${preset.label}
DESIGN TOKENS:
${JSON.stringify(preset.tokens, null, 2)}
ART DIRECTION:
${preset.instructions}
Treat this as art direction, not a rigid template. Adapt it to the user's product, industry, audience and functionality.`;
}
