export type ModelProvider = 'google' | 'groq';
export type ModelMessage = { role: 'system' | 'developer' | 'user' | 'assistant'; content: string };

export class ModelProviderError extends Error {
  readonly statusCode: number;
  readonly fallbackEligible: boolean;
  constructor(message: string, statusCode = 503, fallbackEligible = false) {
    super(message);
    this.name = 'ModelProviderError';
    this.statusCode = statusCode;
    this.fallbackEligible = fallbackEligible;
  }
}

const MODEL_PRESETS: Record<string, { name: string; provider: ModelProvider; model: string; capabilities: string[] }> = {
  'google/gemini-3.5-flash-lite': { name: 'Gemini 3.5 Flash-Lite (Google free-tier eligible)', provider: 'google', model: 'gemini-3.5-flash-lite', capabilities: ['text', 'tools', 'multimodal'] },
  'google/gemini-3.1-flash-lite': { name: 'Gemini 3.1 Flash-Lite (secondary fallback)', provider: 'google', model: 'gemini-3.1-flash-lite', capabilities: ['text', 'tools', 'multimodal'] },
  'openai/gpt-oss-120b': { name: 'Groq GPT-OSS 120B (secondary fallback)', provider: 'groq', model: 'openai/gpt-oss-120b', capabilities: ['text', 'tools'] },
  'qwen/qwen3-32b': { name: 'Groq Qwen 3 32B (secondary fallback)', provider: 'groq', model: 'qwen/qwen3-32b', capabilities: ['text', 'tools'] },
  'openai/gpt-oss-20b': { name: 'Groq GPT-OSS 20B (lightweight fallback)', provider: 'groq', model: 'openai/gpt-oss-20b', capabilities: ['text', 'tools'] },
};

export function normalizeGeminiModelId(modelName: string) { return modelName.trim(); }
function hasConfiguredValue(...values: (string | undefined)[]) { return values.some(value => Boolean(value?.trim())); }
function configuredProvider(provider: ModelProvider): boolean {
  if (provider === 'google') return hasConfiguredValue(process.env.GEMINI_API_KEY, process.env.GOOGLE_API_KEY);
  if (provider === 'groq') return hasConfiguredValue(process.env.GROQ_API_KEY);
  return false;
}

const BRAM_MODEL_PREFERENCES: Record<string, string> = {
  // All three modes stay on the free-tier-eligible Flash-Lite model. Bram's
  // quality/speed tiers are controlled by Gemini 3 thinking levels.
  bram_lite: 'google/gemini-3.5-flash-lite',
  bram_fast: 'google/gemini-3.5-flash-lite',
  bram_pro: 'google/gemini-3.5-flash-lite',
};

const BRAM_MODEL_PREFERENCE_FALLBACKS: Record<string, string> = {
  bram_lite: 'openai/gpt-oss-20b',
  bram_fast: 'qwen/qwen3-32b',
  bram_pro: 'openai/gpt-oss-120b',
};

export function getBramModelPreferenceFallback(value: string): string | null {
  return BRAM_MODEL_PREFERENCE_FALLBACKS[value.trim().toLowerCase()] || null;
}

export function resolveBramModelPreference(value: string): string | null {
  const preference = value.trim().toLowerCase();
  if (preference === 'auto' || !preference) return null;
  const mapped = BRAM_MODEL_PREFERENCES[preference];
  if (!mapped) throw new ModelProviderError('Choose Auto, Bram Lite, Bram Fast, or Bram Pro.', 400);
  return mapped;
}

export function getBramModelOptions() {
  return [
    { id: 'auto', name: 'Auto', description: 'Best model for your task (Recommended)', recommended: true },
    { id: 'bram_lite', name: 'Bram Lite', description: 'Quick answers and lightweight edits' },
    { id: 'bram_fast', name: 'Bram Fast', description: 'High-speed building and everyday coding' },
    { id: 'bram_pro', name: 'Bram Pro', description: 'Deep reasoning, complex architecture, and debugging' },
  ];
}

const modelHealth = new Map<string, { status: 'healthy' | 'unavailable'; checkedAt: string; statusCode?: number }>();

export function recordModelHealth(modelName: string, healthy: boolean, statusCode?: number) {
  const resolved = resolveModel(modelName);
  modelHealth.set(resolved.model, {
    status: healthy ? 'healthy' : 'unavailable',
    checkedAt: new Date().toISOString(),
    ...(statusCode ? { statusCode } : {}),
  });
}

export function getModelProviderStatus() {
  return Object.entries(MODEL_PRESETS).map(([id, model]) => {
    const health = modelHealth.get(model.model);
    return {
      id, name: model.name, provider: model.provider, model: model.model,
      capabilities: model.capabilities,
      credential_present: configuredProvider(model.provider),
      configured: configuredProvider(model.provider),
      health_status: health?.status || 'unknown',
      health_checked_at: health?.checkedAt || null,
      health_status_code: health?.statusCode || null,
      operational: health?.status === 'healthy',
      tier: model.provider === 'google' ? 'free' as const : 'fallback' as const,
    };
  });
}

const SUPPORTED_GEMINI_TEXT_MODELS = new Set(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
const LEGACY_GEMINI_MODEL_ALIASES: Record<string, string> = {
  'google/gemini-2.5-flash-lite': 'google/gemini-3.5-flash-lite',
  'google/gemini-2.5-flash': 'google/gemini-3.5-flash-lite',
  'google/gemini-2.5-pro': 'google/gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-3.5-flash-lite',
};

export function resolveModel(modelName: string): { provider: ModelProvider; model: string } {
  const preference = modelName.trim().toLowerCase();
  if (BRAM_MODEL_PREFERENCES[preference]) return resolveModel(BRAM_MODEL_PREFERENCES[preference]);
  const normalized = modelName.trim();
  const canonical = LEGACY_GEMINI_MODEL_ALIASES[normalized] || normalized;
  const preset = MODEL_PRESETS[canonical];
  if (preset) return { provider: preset.provider, model: preset.model };
  const matchingPreset = Object.values(MODEL_PRESETS).find(entry => entry.model === canonical);
  if (matchingPreset) return { provider: matchingPreset.provider, model: matchingPreset.model };
  const separator = canonical.indexOf('/');
  if (separator > 0) {
    const provider = canonical.slice(0, separator);
    const model = canonical.slice(separator + 1);
    if (provider === 'google' && SUPPORTED_GEMINI_TEXT_MODELS.has(model)) return { provider: 'google', model: normalizeGeminiModelId(model) };
    if (provider === 'groq' && Object.values(MODEL_PRESETS).some(entry => entry.provider === 'groq' && entry.model === model)) return { provider: 'groq', model };
    throw new ModelProviderError('The requested model is not in the approved Gemini or Groq fallback registry.', 400);
  }
  if (SUPPORTED_GEMINI_TEXT_MODELS.has(canonical)) return { provider: 'google', model: normalizeGeminiModelId(canonical) };
  throw new ModelProviderError('Choose a supported model from the free-tier Gemini registry or approved Groq fallback registry.', 400);
}

export function getDefaultTextModel(mode: 'chat' | 'reasoning' | 'research' = 'chat') {
  if (mode === 'research') {
    if (!configuredProvider('google')) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY or GOOGLE_API_KEY before using Research.', 503);
    return 'google/gemini-3.5-flash-lite';
  }
  const configured = mode === 'reasoning'
    ? process.env.BRAM_REASONING_MODEL?.trim() || process.env.LEO_REASONING_MODEL?.trim() || process.env.LEO_CHAT_MODEL?.trim()
    : process.env.LEO_CHAT_MODEL?.trim();
  if (configured) {
    try {
      const configuredId = configured.includes('/') ? configured : `google/${configured}`;
      const resolved = resolveModel(configuredId);
      if (configuredProvider(resolved.provider) && (mode !== 'chat' || resolved.provider === 'google')) return `${resolved.provider}/${resolved.model}`;
    } catch { /* Ignore paid, retired, or invalid overrides and use the free default. */ }
  }
  if (!configuredProvider('google')) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY or GOOGLE_API_KEY before using Bram chat.', 503);
  return 'google/gemini-3.5-flash-lite';
}

export function isProviderConfigured(provider: ModelProvider) { return configuredProvider(provider); }
