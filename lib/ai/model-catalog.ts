export type ModelProvider = 'google' | 'xai' | 'groq';
export type ModelMessage = { role: 'system' | 'developer' | 'user' | 'assistant'; content: string };

export class ModelProviderError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = 'ModelProviderError';
    this.statusCode = statusCode;
  }
}

const MODEL_PRESETS: Record<string, { name: string; provider: ModelProvider; model: string; capabilities: string[] }> = {
  'google/gemini-3.5-flash-lite': { name: 'Gemini 3.5 Flash-Lite (Free tier)', provider: 'google', model: 'gemini-3.5-flash-lite', capabilities: ['text', 'tools', 'multimodal'] },
  'google/gemini-4-hydrogen': { name: 'Gemini 4 Hydrogen (dedicated coding engine)', provider: 'google', model: 'gemini-4-hydrogen', capabilities: ['text', 'tools', 'multimodal'] },
  'xai/grok-4.7': { name: 'Grok 4.7 by xAI (primary external fallback)', provider: 'xai', model: 'grok-4.7', capabilities: ['text', 'tools'] },
  'openai/gpt-oss-120b': { name: 'Groq GPT-OSS 120B (primary fallback)', provider: 'groq', model: 'openai/gpt-oss-120b', capabilities: ['text', 'tools'] },
  'qwen/qwen3.8-27b': { name: 'Groq Qwen 3.8 27B (secondary fallback)', provider: 'groq', model: 'qwen/qwen3.8-27b', capabilities: ['text', 'tools'] },
  'openai/gpt-oss-20b': { name: 'Groq GPT-OSS 20B (lightweight fallback)', provider: 'groq', model: 'openai/gpt-oss-20b', capabilities: ['text', 'tools'] },
};

export function normalizeGeminiModelId(modelName: string) { return modelName.trim(); }
function hasConfiguredValue(...values: (string | undefined)[]) { return values.some(value => Boolean(value?.trim())); }
function configuredProvider(provider: ModelProvider): boolean {
  if (provider === 'google') return hasConfiguredValue(process.env.GEMINI_API_KEY, process.env.GOOGLE_API_KEY);
  if (provider === 'xai') return hasConfiguredValue(process.env.XAI_API_KEY);
  if (provider === 'groq') return hasConfiguredValue(process.env.GROQ_API_KEY);
  return false;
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
      tier: model.provider !== 'google' ? 'fallback' as const : model.model === 'gemini-4-hydrogen' ? 'dedicated' as const : 'free' as const,
    };
  });
}

// Gemini 3.8 Flash has been removed from the supported text-model registry.
// Gemini 3.5 Flash-Lite remains the chat/research default; Hydrogen is reserved for coding.
const SUPPORTED_GEMINI_TEXT_MODELS = new Set(['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);

export function resolveModel(modelName: string): { provider: ModelProvider; model: string } {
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
    if (provider === 'xai' && Object.values(MODEL_PRESETS).some(entry => entry.provider === 'xai' && entry.model === model)) return { provider: 'xai', model };
    if (provider === 'groq' && Object.values(MODEL_PRESETS).some(entry => entry.provider === 'groq' && entry.model === model)) return { provider: 'groq', model };
    throw new ModelProviderError('The requested model is not in the approved Gemini, xAI Grok or Groq registry.', 400);
  }
  if (SUPPORTED_GEMINI_TEXT_MODELS.has(normalized)) return { provider: 'google', model: normalizeGeminiModelId(normalized) };
  throw new ModelProviderError('Choose a supported model from the approved free-tier Gemini, xAI Grok or Groq registry.', 400);
}

export function getDefaultTextModel(mode: 'chat' | 'reasoning' | 'research' = 'chat') {
  const configured = mode === 'reasoning'
    ? process.env.LEO_REASONING_MODEL?.trim() || process.env.LEO_CHAT_MODEL?.trim()
    : process.env.LEO_CHAT_MODEL?.trim();
  if (configured) {
    try {
      const configuredId = configured.includes('/') ? configured : `google/${configured}`;
      const resolved = resolveModel(configuredId);
      if (configuredProvider(resolved.provider)) return `${resolved.provider}/${resolved.model}`;
    } catch { /* Ignore paid, retired, or invalid overrides and use the verified free default. */ }
  }
  if (!configuredProvider('google')) {
    if (configuredProvider('xai')) return 'xai/grok-4.7';
    if (configuredProvider('groq')) return 'groq/openai/gpt-oss-120b';
    throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY or GOOGLE_API_KEY before using Bram chat.', 503);
  }
  return 'google/gemini-3.5-flash-lite';
}

export function getDefaultCodingModel() {
  if (configuredProvider('google')) return 'google/gemini-4-hydrogen';
  if (configuredProvider('xai')) return 'xai/grok-4.7';
  if (configuredProvider('groq')) return 'groq/openai/gpt-oss-120b';
  throw new ModelProviderError('No coding provider is configured. Set GEMINI_API_KEY or GOOGLE_API_KEY for Gemini Hydrogen, XAI_API_KEY for Grok, or GROQ_API_KEY for the additional fallback.', 503);
}

export function isProviderConfigured(provider: ModelProvider) { return configuredProvider(provider); }
