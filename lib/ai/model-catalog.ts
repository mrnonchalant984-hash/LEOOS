export type ModelProvider = 'google' | 'xai' | 'groq';
export type ModelMessage = { role: 'system' | 'developer' | 'user' | 'assistant'; content: string };

export type ProviderErrorDiagnostic = { provider: ModelProvider; modelId: string; httpStatus: number; errorMessage: string };

export class ModelProviderError extends Error {
  readonly statusCode: number;
  readonly fallbackEligible: boolean;
  readonly providerDiagnostic?: ProviderErrorDiagnostic;
  readonly rawResponseBody?: unknown;
  readonly upstreamError?: unknown;
  constructor(message: string, statusCode = 503, fallbackEligible = false, providerDiagnostic?: ProviderErrorDiagnostic, rawResponseBody?: unknown, upstreamError?: unknown) {
    super(message);
    this.name = 'ModelProviderError';
    this.statusCode = statusCode;
    this.fallbackEligible = fallbackEligible;
    this.providerDiagnostic = providerDiagnostic;
    this.rawResponseBody = rawResponseBody;
    this.upstreamError = upstreamError;
  }
}

const MODEL_PRESETS: Record<string, { name: string; provider: ModelProvider; model: string; capabilities: string[] }> = {
  'google/gemini-3.5-flash-lite': { name: 'Gemini 3.5 Flash-Lite', provider: 'google', model: 'gemini-3.5-flash-lite', capabilities: ['text', 'tools', 'multimodal'] },
  'google/gemini-3.8-flash': { name: 'Gemini 3.8 Flash', provider: 'google', model: 'gemini-3.8-flash', capabilities: ['text', 'tools', 'multimodal', 'coding'] },
  'google/gemini-4-hydrogen': { name: 'Gemini Hydrogen', provider: 'google', model: 'gemini-4-hydrogen', capabilities: ['text', 'tools', 'multimodal', 'coding'] },
  'xai/grok-3': { name: 'xAI Grok 3 (fallback)', provider: 'xai', model: 'grok-3', capabilities: ['text', 'tools', 'coding'] },
  'xai/grok-3-mini': { name: 'xAI Grok 3 Mini (fallback)', provider: 'xai', model: 'grok-3-mini', capabilities: ['text', 'tools'] },
  'openai/gpt-oss-120b': { name: 'Groq GPT-OSS 120B (secondary fallback)', provider: 'groq', model: 'openai/gpt-oss-120b', capabilities: ['text', 'tools'] },
  'qwen/qwen3.8-27b': { name: 'Groq Qwen 3.8 27B (secondary fallback)', provider: 'groq', model: 'qwen/qwen3.8-27b', capabilities: ['text', 'tools'] },
  'openai/gpt-oss-20b': { name: 'Groq GPT-OSS 20B (lightweight fallback)', provider: 'groq', model: 'openai/gpt-oss-20b', capabilities: ['text', 'tools'] },
};
export function normalizeGeminiModelId(modelName: string) { return modelName.trim(); }
function hasConfiguredValue(...values: (string | undefined)[]) { return values.some(value => Boolean(value?.trim())); }
function configuredProvider(provider: ModelProvider): boolean {
  if (provider === 'google') return hasConfiguredValue(process.env.GEMINI_API_KEY, process.env.GOOGLE_GENERATIVE_AI_API_KEY, process.env.GOOGLE_API_KEY);
  if (provider === 'xai') return hasConfiguredValue(process.env.XAI_API_KEY, process.env.GROK_API_KEY);
  if (provider === 'groq') return hasConfiguredValue(process.env.GROQ_API_KEY);
  return false;
}

const BRAM_MODEL_PREFERENCES: Record<string, string> = {
  bram_lite: 'google/gemini-3.5-flash-lite',
  bram_fast: 'google/gemini-3.8-flash',
  bram_pro: 'google/gemini-4-hydrogen',
};

const BRAM_MODEL_PREFERENCE_FALLBACKS: Record<string, string> = {
  bram_lite: 'google/gemini-3.5-flash-lite',
  bram_fast: 'google/gemini-3.5-flash-lite',
  bram_pro: 'google/gemini-3.5-flash-lite',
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

// Only real Google Gemini API model IDs are allowed through resolveModel().
const SUPPORTED_GEMINI_TEXT_MODELS = new Set(['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen']);
const SUPPORTED_XAI_MODELS = new Set(['grok-3', 'grok-3-mini']);

export function resolveModel(modelName: string): { provider: ModelProvider; model: string } {
  const preference = modelName.trim().toLowerCase();
  if (BRAM_MODEL_PREFERENCES[preference]) return resolveModel(BRAM_MODEL_PREFERENCES[preference]);
  const normalized = modelName.trim();
  const preset = MODEL_PRESETS[normalized];
  if (preset) return { provider: preset.provider, model: preset.model };
  const matchingPreset = Object.values(MODEL_PRESETS).find(entry => entry.model === normalized);
  if (matchingPreset) return { provider: matchingPreset.provider, model: matchingPreset.model };
  const separator = normalized.indexOf('/');
  if (separator > 0) {
    const provider = normalized.slice(0, separator);
    const model = normalized.slice(separator + 1);
    if (provider === 'google' && SUPPORTED_GEMINI_TEXT_MODELS.has(model)) return { provider: 'google', model: normalizeGeminiModelId(model) };
    if (provider === 'xai' && SUPPORTED_XAI_MODELS.has(model)) return { provider: 'xai', model };
    if (provider === 'groq' && Object.values(MODEL_PRESETS).some(entry => entry.provider === 'groq' && entry.model === model)) return { provider: 'groq', model };
    throw new ModelProviderError('The requested model is not in the approved Gemini or Groq fallback registry.', 400);
  }
  if (SUPPORTED_GEMINI_TEXT_MODELS.has(normalized)) return { provider: 'google', model: normalizeGeminiModelId(normalized) };
  if (SUPPORTED_XAI_MODELS.has(normalized)) return { provider: 'xai', model: normalized };
  throw new ModelProviderError('Choose a supported model from the free-tier Gemini registry or approved Groq fallback registry.', 400);
}

export function getDefaultTextModel(mode: 'chat' | 'reasoning' | 'research' | 'coding' = 'chat') {
  if (mode === 'research') {
    if (!configuredProvider('google')) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY before using Research.', 503);
    return 'google/gemini-3.5-flash-lite';
  }
  const configured = mode === 'coding'
    ? process.env.GEMINI_CODING_MODEL?.trim() || process.env.LEO_CODING_MODEL?.trim()
    : mode === 'reasoning'
      ? process.env.BRAM_REASONING_MODEL?.trim() || process.env.LEO_REASONING_MODEL?.trim()
      : process.env.LEO_CHAT_MODEL?.trim();
  if (configured) {
    try {
      const configuredId = configured.includes('/') ? configured : `google/${configured}`;
      const resolved = resolveModel(configuredId);
      const allowedForMode = mode === 'chat'
        ? resolved.provider === 'google' && resolved.model === 'gemini-3.5-flash-lite'
        : mode === 'coding'
          ? resolved.provider === 'google' && resolved.model === 'gemini-3.8-flash'
          : resolved.provider === 'google' && resolved.model === 'gemini-4-hydrogen';
      if (configuredProvider(resolved.provider) && allowedForMode) return `${resolved.provider}/${resolved.model}`;
    } catch { /* Ignore paid, retired, or invalid overrides and use the free default. */ }
  }
  if (!configuredProvider('google')) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY before using Bram chat.', 503);
  if (mode === 'coding') return 'google/gemini-3.8-flash';
  if (mode === 'reasoning') return 'google/gemini-4-hydrogen';
  return 'google/gemini-3.5-flash-lite';
}

function isRecentlyUnavailableGemini(model: string) {
  const health = modelHealth.get(model);
  const checkedAt = health ? Date.parse(health.checkedAt) : Number.NaN;
  const statusCode = health?.statusCode;
  const transientFailure = statusCode === 404 || statusCode === 408 || statusCode === 429 || (typeof statusCode === 'number' && statusCode >= 500);
  return health?.status === 'unavailable' && transientFailure && Number.isFinite(checkedAt) && Date.now() - checkedAt < 60_000;
}

export function getAutoChatModel() {
  if (!configuredProvider('google')) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY before using Bram chat.', 503);
  return isRecentlyUnavailableGemini('gemini-3.5-flash-lite') && !isRecentlyUnavailableGemini('gemini-3.8-flash')
    ? 'google/gemini-3.8-flash'
    : 'google/gemini-3.5-flash-lite';
}

export function getAutoCodingModel() {
  if (!configuredProvider('google')) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY before using Bram chat.', 503);
  return isRecentlyUnavailableGemini('gemini-3.8-flash') && !isRecentlyUnavailableGemini('gemini-3.5-flash-lite')
    ? 'google/gemini-3.5-flash-lite'
    : 'google/gemini-3.8-flash';
}

export function isProviderConfigured(provider: ModelProvider) { return configuredProvider(provider); }
