import { getModelProviderStatus, isProviderConfigured, ModelProviderError, resolveModel } from './model-catalog.ts';

function providerStatus(error: unknown) {
  if (error instanceof ModelProviderError) return error.statusCode;
  if (error && typeof error === 'object' && 'status' in error && typeof error.status === 'number') return error.status;
  return null;
}

function isTransientNetworkError(error: unknown) {
  if (!(error instanceof Error)) return false;
  const cause = 'cause' in error && error.cause && typeof error.cause === 'object'
    ? error.cause as { code?: unknown }
    : null;
  const code = typeof cause?.code === 'string' ? cause.code : '';
  return /^(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|UND_ERR_SOCKET)$/.test(code) ||
    (error instanceof TypeError && /fetch|network|socket/i.test(error.message));
}

export function isRetryableProviderFailure(error: unknown) {
  const status = providerStatus(error);
  return status === 408 || status === 409 || status === 429 || (status !== null && status >= 500) ||
    (status === 400 && error instanceof ModelProviderError && error.fallbackEligible) ||
    (status === null && isTransientNetworkError(error));
}

function isRetryableFallbackFailure(error: unknown) {
  const status = providerStatus(error);
  return status === 408 || status === 409 || status === 429 ||
    (status !== null && status >= 500) ||
    (status === 400 && error instanceof ModelProviderError && error.fallbackEligible) ||
    (status === null && isTransientNetworkError(error));
}


export function getSafeFallbackModels(
  primaryModel: string,
  configuredFallback = process.env.LEO_FALLBACK_MODEL?.trim(),
  _customAgent = false,
  configured: (provider: ReturnType<typeof resolveModel>['provider']) => boolean = isProviderConfigured,
  requiredCapability?: string,
): string[] {
  const primary = resolveModel(primaryModel);
  if (!configured('google') && !configured('groq')) return [];
  const canonical = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const groqFallbacks = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
  const candidates: string[] = [];
  if (configuredFallback) candidates.push(configuredFallback);
  candidates.push(...canonical.map(model => `google/${model}`));
  if (configured('groq')) candidates.push(...groqFallbacks);
  const seen = new Set([primary.model, `${primary.provider}/${primary.model}`]);
  return candidates.flatMap(candidate => {
    try {
      const fallback = resolveModel(candidate);
      const key = `${fallback.provider}/${fallback.model}`;
      const entry = getModelProviderStatus().find(model => model.provider === fallback.provider && model.model === fallback.model);
      if (!['google', 'groq'].includes(fallback.provider) || !configured(fallback.provider) || seen.has(key) || !entry ||
          (requiredCapability && !entry.capabilities.includes(requiredCapability))) return [];
      seen.add(key);
      return [key];
    } catch { return []; }
  });
}

export function getSafeFallbackModel(
  primaryModel: string,
  configuredFallback = process.env.LEO_FALLBACK_MODEL?.trim(),
  customAgent = false,
  configured: (provider: ReturnType<typeof resolveModel>['provider']) => boolean = isProviderConfigured,
  requiredCapability?: string,
): string | undefined {
  return getSafeFallbackModels(primaryModel, configuredFallback, customAgent, configured, requiredCapability)[0];
}

function safeErrorStatus(error: unknown) {
  const status = providerStatus(error);
  return status === null ? undefined : status;
}

function logFallbackEvent(event: string, fields: Record<string, string | number | boolean | undefined>) {
  // Intentionally log metadata only: never include prompts, headers, or secrets.
  console.info(JSON.stringify({ time: new Date().toISOString(), level: 'info', event, ...fields }));
}

const TRANSIENT_OVERLOAD_STATUSES = new Set([429, 502, 503, 504]);
const OVERLOAD_RETRY_DELAY_MS = 1500;
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function generateWithExplicitFallback<T>(
  primaryModel: string,
  fallbackModel: string | string[] | undefined,
  generate: (model: string) => Promise<T>,
  configured: (provider: ReturnType<typeof resolveModel>['provider']) => boolean = isProviderConfigured,
  options: {
    maxFallbackAttempts?: number;
    shouldFallbackOnError?: (error: unknown) => boolean;
  } = {},
) {
  const primary = resolveModel(primaryModel);
  const primaryId = `${primary.provider}/${primary.model}`;
  const shouldFallbackOnError = options.shouldFallbackOnError || (() => true);
  const rawCandidates = Array.isArray(fallbackModel) ? fallbackModel : fallbackModel ? [fallbackModel] : [];
  const candidates: string[] = [];
  const seen = new Set([primaryId]);
  for (const candidate of rawCandidates) {
    try {
      const resolved = resolveModel(candidate);
      const id = `${resolved.provider}/${resolved.model}`;
      if (['google', 'groq'].includes(resolved.provider) && !seen.has(id) && configured(resolved.provider)) {
        seen.add(id);
        candidates.push(id);
      }
    } catch { /* Ignore unsupported fallback IDs; never send unvalidated model names upstream. */ }
  }
  const maxFallbackAttempts = Math.max(0, Math.min(6, Math.trunc(options.maxFallbackAttempts ?? (Array.isArray(fallbackModel) ? candidates.length : 1))));
  const candidateAttempts = Array.isArray(fallbackModel)
    ? candidates.slice(0, maxFallbackAttempts)
    : Array.from({ length: candidates.length ? maxFallbackAttempts : 0 }, () => candidates[0]);
  const runModel = async (modelId: string, allowOverloadRetry: boolean): Promise<T> => {
    try { return await generate(modelId); }
    catch (error) {
      const status = providerStatus(error);
      if (allowOverloadRetry && status !== null && TRANSIENT_OVERLOAD_STATUSES.has(status) && shouldFallbackOnError(error)) {
        logFallbackEvent('bram.ai.overload_retry', { model: modelId, status_code: status, delay_ms: OVERLOAD_RETRY_DELAY_MS });
        await delay(OVERLOAD_RETRY_DELAY_MS);
        return await generate(modelId);
      }
      throw error;
    }
  };

  if (!configured(primary.provider)) {
    if (!candidates.length || maxFallbackAttempts === 0) {
      throw new ModelProviderError(`The selected provider (${primary.provider}) is not configured and no fallback is available.`, 503);
    }
    let lastError: unknown;
    for (const candidate of candidateAttempts) {
      try {
        const result = await runModel(candidate, true);
        return { result, model: candidate, fallback_used: true };
      } catch (error) {
        lastError = error;
        if (!isRetryableFallbackFailure(error) || !shouldFallbackOnError(error)) throw error;
      }
    }
    throw lastError;
  }

  try {
    return { result: await runModel(primaryId, true), model: primaryId, fallback_used: false };
  } catch (primaryError) {
    if (!candidates.length || maxFallbackAttempts === 0 ||
        !isRetryableProviderFailure(primaryError) || !shouldFallbackOnError(primaryError)) throw primaryError;
    let lastError: unknown = primaryError;
    for (const candidate of candidateAttempts) {
      const resolved = resolveModel(candidate);
      logFallbackEvent('bram.ai.fallback.start', {
        primary_model: primary.model,
        fallback_model: resolved.model,
        reason: 'primary_model_failed',
        status_code: safeErrorStatus(lastError),
      });
      try {
        const result = await runModel(candidate, true);
        logFallbackEvent('bram.ai.fallback.success', { primary_model: primary.model, fallback_model: resolved.model });
        return { result, model: candidate, fallback_used: true };
      } catch (fallbackError) {
        lastError = fallbackError;
        logFallbackEvent('bram.ai.fallback.failure', {
          primary_model: primary.model,
          fallback_model: resolved.model,
          status_code: safeErrorStatus(fallbackError),
          error_type: fallbackError instanceof Error ? fallbackError.name : 'unknown',
        });
        if (!isRetryableFallbackFailure(fallbackError) || !shouldFallbackOnError(fallbackError)) throw fallbackError;
      }
    }
    const status = safeErrorStatus(lastError) || safeErrorStatus(primaryError) || 503;
    throw new ModelProviderError(
      `Gemini primary model ${primary.model} and the available Gemini/Groq fallback chain failed. Latest provider status: HTTP ${status}.`,
      status,
    );
  }
}
