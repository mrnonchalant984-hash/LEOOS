import { getModelProviderStatus, isProviderConfigured, ModelProviderError, resolveModel } from './model-catalog.ts';

function providerStatus(error: unknown) {
  if (error instanceof ModelProviderError) return error.statusCode;
  if (error && typeof error === 'object' && 'status' in error && typeof error.status === 'number') return error.status;
  return null;
}

function isDeadlineExceeded(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const record = error as Record<string, unknown>;
  const diagnostic = record.providerDiagnostic && typeof record.providerDiagnostic === 'object'
    ? record.providerDiagnostic as Record<string, unknown>
    : {};
  const message = [record.message, record.errorMessage, diagnostic.errorMessage]
    .filter((value): value is string => typeof value === 'string')
    .join(' ');
  return providerStatus(error) === 504 || /DEADLINE_EXCEEDED|deadline expired|HTTP\s*504/i.test(message);
}

function isMissingModelPricing(error: unknown) {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'model_pricing_missing');
}

function isTransientNetworkError(error: unknown) {
  if (!(error instanceof Error)) return false;
  const cause = 'cause' in error && error.cause && typeof error.cause === 'object'
    ? error.cause as { code?: unknown }
    : null;
  const code = typeof cause?.code === 'string' ? cause.code : '';
  return error.name === 'AbortError' || error.name === 'TimeoutError' ||
    /^(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|UND_ERR_SOCKET)$/.test(code) ||
    (error instanceof TypeError && /fetch|network|socket/i.test(error.message));
}

export function isRetryableProviderFailure(error: unknown) {
  const status = providerStatus(error);
  return isMissingModelPricing(error) || isDeadlineExceeded(error) || status === 408 || status === 409 || status === 429 || (status !== null && status >= 500) ||
    ((status === 400 || status === 404) && error instanceof ModelProviderError && error.fallbackEligible) ||
    (status === null && isTransientNetworkError(error));
}

function isRetryableFallbackFailure(error: unknown) {
  const status = providerStatus(error);
  return isMissingModelPricing(error) || isDeadlineExceeded(error) || status === 408 || status === 409 || status === 429 ||
    (status !== null && status >= 500) ||
    ((status === 400 || status === 404) && error instanceof ModelProviderError && error.fallbackEligible) ||
    (status === null && isTransientNetworkError(error));
}


export function getSafeFallbackModels(
  primaryModel: string,
  configuredFallback = process.env.LEO_FALLBACK_MODEL?.trim(),
  _customAgent = false,
  configured: (provider: ReturnType<typeof resolveModel>['provider']) => boolean = isProviderConfigured,
  requiredCapability?: string,
  preferredFallbackModel?: string | null,
  estimatedInputTokens = 0,
  maxGroqFallbackInputTokens = 64_000,
): string[] {
  const primary = resolveModel(primaryModel);
  if (!configured('google') && !configured('xai') && !configured('groq')) return [];
  const primaryGemini = primary.provider === 'google' ? primary.model : '';
  const secondaryGemini: Record<string, string[]> = {
    'gemini-3.5-flash-lite': ['google/gemini-3.8-flash'],
    'gemini-3.8-flash': ['google/gemini-3.5-flash-lite'],
    'gemini-4-hydrogen': ['google/gemini-3.8-flash', 'google/gemini-3.5-flash-lite'],
  };
  const externalFallbackAllowed = Number.isFinite(estimatedInputTokens) && estimatedInputTokens < maxGroqFallbackInputTokens;
  const candidates: string[] = [
    ...(secondaryGemini[primaryGemini] || ['google/gemini-3.8-flash', 'google/gemini-3.5-flash-lite']),
    ...(externalFallbackAllowed && configured('xai') ? ['xai/grok-3', 'xai/grok-3-mini'] : []),
    ...(externalFallbackAllowed && configured('groq') ? ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'] : []),
  ];
  const seen = new Set([primary.model, `${primary.provider}/${primary.model}`]);
  return candidates.flatMap(candidate => {
    try {
      const fallback = resolveModel(candidate);
      const key = `${fallback.provider}/${fallback.model}`;
      const entry = getModelProviderStatus().find(model => model.provider === fallback.provider && model.model === fallback.model);
      const checkedAt = entry?.health_checked_at ? Date.parse(entry.health_checked_at) : Number.NaN;
      const healthStatusCode = entry?.health_status_code;
      const transientHealthFailure = healthStatusCode === 404 || healthStatusCode === 408 || healthStatusCode === 429 || (typeof healthStatusCode === 'number' && healthStatusCode >= 500);
      const recentlyUnavailable = entry?.health_status === 'unavailable' && transientHealthFailure && Number.isFinite(checkedAt) && Date.now() - checkedAt < 60_000;
      if (!['google', 'xai', 'groq'].includes(fallback.provider) || !configured(fallback.provider) || seen.has(key) || !entry || recentlyUnavailable ||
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

function isCrossProviderFirstFailure(error: unknown) {
  const status = providerStatus(error);
  return status === 404 || status === 408 || status === 429 || (status !== null && status >= 500) ||
    (status === null && isTransientNetworkError(error));
}

function logFallbackEvent(event: string, fields: Record<string, string | number | boolean | undefined>) {
  // Intentionally log metadata only: never include prompts, headers, or secrets.
  console.info(JSON.stringify({ time: new Date().toISOString(), level: 'info', event, ...fields }));
}

export async function generateWithExplicitFallback<T>(
  primaryModel: string,
  fallbackModel: string | string[] | undefined,
  generate: (model: string) => Promise<T>,
  configured: (provider: ReturnType<typeof resolveModel>['provider']) => boolean = isProviderConfigured,
  options: {
    maxFallbackAttempts?: number;
    shouldFallbackOnError?: (error: unknown) => boolean;
    /** Optional allow-list for fallback providers. */
    allowedFallbackProviders?: Array<ReturnType<typeof resolveModel>['provider']>;
    /** On transient provider outages/timeouts, try an independent provider before same-provider models. */
    preferCrossProviderOnTransientFailure?: boolean;
    maxTransientRetries?: number;
    baseRetryDelayMs?: number;
    delayFn?: (ms: number) => Promise<void>;
  } = {},
) {
  const primary = resolveModel(primaryModel);
  const primaryId = `${primary.provider}/${primary.model}`;
  const shouldFallbackOnError = options.shouldFallbackOnError || (() => true);
  const allowedFallbackProviders = new Set(options.allowedFallbackProviders || ['google', 'xai', 'groq']);
  const rawCandidates = Array.isArray(fallbackModel) ? fallbackModel : fallbackModel ? [fallbackModel] : [];
  const candidates: string[] = [];
  const seen = new Set([primaryId]);
  for (const candidate of rawCandidates) {
    try {
      const resolved = resolveModel(candidate);
      const id = `${resolved.provider}/${resolved.model}`;
      if (allowedFallbackProviders.has(resolved.provider) && !seen.has(id) && configured(resolved.provider)) {
        seen.add(id);
        candidates.push(id);
      }
    } catch { /* Ignore unsupported fallback IDs; never send unvalidated model names upstream. */ }
  }
  const maxFallbackAttempts = Math.max(0, Math.min(6, Math.trunc(options.maxFallbackAttempts ?? (Array.isArray(fallbackModel) ? candidates.length : 1))));
  // Rotate immediately instead of retrying the same model after quota, overload, deadline, or model-ID failures.
  const maxTransientRetries = Math.max(0, Math.min(3, Math.trunc(options.maxTransientRetries ?? 0)));
  const baseRetryDelayMs = Math.max(50, Math.min(2_000, Math.trunc(options.baseRetryDelayMs ?? 450)));
  const delay = options.delayFn || ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const runWithRetry = async (modelId: string) => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxTransientRetries; attempt += 1) {
      try { return await generate(modelId); }
      catch (error) {
        lastError = error;
        // A Gemini deadline is not useful to retry on the same model: immediately
        // hand the request to the fast-model fallback instead of repeating a 504.
        const status = providerStatus(error);
        if (isDeadlineExceeded(error) || status === 404 || status === 429 || status === 503 || status === 504 || (status === 400 && error instanceof ModelProviderError && error.fallbackEligible) || !isRetryableProviderFailure(error) || attempt >= maxTransientRetries || !shouldFallbackOnError(error)) throw error;
        const delayMs = Math.min(4_000, baseRetryDelayMs * (2 ** attempt));
        logFallbackEvent('bram.ai.overload_retry', { model: modelId, attempt: attempt + 1, status_code: safeErrorStatus(error), delay_ms: delayMs });
        await delay(delayMs);
      }
    }
    throw lastError;
  };
  const getCandidateAttempts = (orderedCandidates: string[]) => Array.isArray(fallbackModel)
    ? orderedCandidates.slice(0, maxFallbackAttempts)
    : Array.from({ length: orderedCandidates.length ? maxFallbackAttempts : 0 }, () => orderedCandidates[0]);
  if (!configured(primary.provider)) {
    // If the selected provider has no production credential, try an available
    // independent provider before spending time on another model at that provider.
    const unconfiguredFallbackOrder = [
      ...candidates.filter(candidate => resolveModel(candidate).provider !== primary.provider),
      ...candidates.filter(candidate => resolveModel(candidate).provider === primary.provider),
    ];
    const unconfiguredAttempts = getCandidateAttempts(unconfiguredFallbackOrder);
    if (!unconfiguredAttempts.length || maxFallbackAttempts === 0) {
      throw new ModelProviderError(`The selected provider (${primary.provider}) is not configured and no fallback is available.`, 503);
    }
    let lastError: unknown;
    for (const candidate of unconfiguredAttempts) {
      try {
        const result = await runWithRetry(candidate);
        return { result, model: candidate, fallback_used: true };
      } catch (error) {
        lastError = error;
        if (!isRetryableFallbackFailure(error) || !shouldFallbackOnError(error)) throw error;
      }
    }
    throw lastError;
  }

  try {
    return { result: await runWithRetry(primaryId), model: primaryId, fallback_used: false };
  } catch (primaryError) {
    if (!candidates.length || maxFallbackAttempts === 0 ||
        !isRetryableProviderFailure(primaryError) || !shouldFallbackOnError(primaryError)) throw primaryError;
    let lastError: unknown = primaryError;
    const rateLimitFallbackOrder = options.preferCrossProviderOnTransientFailure && isCrossProviderFirstFailure(primaryError)
      ? [
          ...candidates.filter(candidate => resolveModel(candidate).provider !== primary.provider),
          ...candidates.filter(candidate => resolveModel(candidate).provider === primary.provider),
        ]
      : candidates;
    const primaryFallbackAttempts = getCandidateAttempts(rateLimitFallbackOrder);
    for (const candidate of primaryFallbackAttempts) {
      const resolved = resolveModel(candidate);
      logFallbackEvent('bram.ai.fallback.start', {
        primary_model: primary.model,
        fallback_model: resolved.model,
        reason: 'primary_model_failed',
        status_code: safeErrorStatus(lastError),
      });
      try {
        const result = await runWithRetry(candidate);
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
    // Preserve the original provider failure as the primary diagnostic. A local
    // fallback context guard or a secondary 413 must not erase Gemini's 429.
    const primaryStatus = safeErrorStatus(primaryError);
    const latestFallbackStatus = safeErrorStatus(lastError);
    const status = primaryStatus || latestFallbackStatus || 503;
    const rawResponseBody = primaryError instanceof ModelProviderError ? primaryError.rawResponseBody
      : primaryError && typeof primaryError === 'object'
        ? (primaryError as Record<string, unknown>).responseBody ?? (primaryError as Record<string, unknown>).body
        : undefined;
    const fallbackSummary = lastError instanceof Error
      ? lastError.name + ': ' + lastError.message.slice(0, 240)
      : 'Unknown fallback failure';
    throw new ModelProviderError(
      `Primary model ${primary.model} failed${primaryStatus ? ` (HTTP ${primaryStatus})` : ''}; fallback chain also failed (${fallbackSummary}).`,
      status,
      false,
      undefined,
      rawResponseBody,
      primaryError,
    );
  }
}
