import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { GoogleGenAI as PostHogGoogleGenAI } from '@posthog/ai/gemini';
import { posthogApp, scheduleAiFlush } from '../posthog-server.ts';

/**
 * PostHog AI Observability helpers shared by every server-side LLM call.
 * - sessionId: the conversation (chat session id); falls back to the trace id.
 * - traceId: one turn; every model call in the turn shares it.
 * - distinctId: the authenticated user's Supabase id (never an email).
 */
export type AiAnalyticsContext = { distinctId?: string; sessionId?: string; traceId?: string };

const SAFE_ID = /[^A-Za-z0-9\-_~.@()!':|]/g;
const safeId = (value: string) => value.replace(SAFE_ID, '_').slice(0, 200);

// The request-scoped context set by route handlers with setAiContext(); explicit contexts win over it.
const requestContext = new AsyncLocalStorage<AiAnalyticsContext>();

/**
 * Tag every LLM call made for the rest of this request (user, conversation, turn) without
 * threading an argument through each call site. Call once per route handler, after auth.
 */
export function setAiContext(context: AiAnalyticsContext): void {
  requestContext.enterWith({ ...context, traceId: context.traceId ? safeId(context.traceId) : randomUUID() });
}

/** Resolve one analytics context per turn so all calls in it share a trace id. */
export function withTrace(context?: AiAnalyticsContext): AiAnalyticsContext {
  const merged = { ...requestContext.getStore(), ...context };
  return { ...merged, traceId: merged.traceId ? safeId(merged.traceId) : randomUUID() };
}

/** Per-call arguments for the PostHog wrapper clients. Empty when PostHog is not configured. */
export function aiParams(explicit?: AiAnalyticsContext, extraProperties?: Record<string, unknown>) {
  if (!posthogApp) return {};
  const context = explicit ?? requestContext.getStore();
  const traceId = context?.traceId ? safeId(context.traceId) : randomUUID();
  return {
    ...(context?.distinctId ? { posthogDistinctId: context.distinctId } : {}),
    posthogTraceId: traceId,
    posthogProperties: {
      $ai_session_id: context?.sessionId ? safeId(context.sessionId) : traceId,
      ...extraProperties,
    },
  };
}

type GeminiMethod = (params: Record<string, unknown>, ...rest: unknown[]) => unknown;

/**
 * Gemini client that reports every call to PostHog when a server client is configured.
 * When `context` is given, each call is tagged with that trace/session/user automatically,
 * so existing call sites stay unchanged. Without PostHog configured this is the plain SDK client.
 */
export function createGeminiClient(options: ConstructorParameters<typeof GoogleGenAI>[0], context?: AiAnalyticsContext): GoogleGenAI {
  if (!posthogApp) return new GoogleGenAI(options);
  // privacyMode is left at the SDK default (false): prompts and completions are captured.
  const client = new PostHogGoogleGenAI({ ...options, posthog: posthogApp } as never) as unknown as GoogleGenAI;
  // Without an explicit context the per-request one from setAiContext() is read at call time.
  const tagged = context ? withTrace(context) : undefined;
  const models = client.models as unknown as Record<string, GeminiMethod>;
  for (const method of ['generateContent', 'generateContentStream', 'embedContent']) {
    const original = models[method];
    if (typeof original !== 'function') continue;
    models[method] = (params, ...rest) => original.call(models, { ...aiParams(tagged), ...params }, ...rest);
  }
  return client;
}

type ManualGeneration = {
  context?: AiAnalyticsContext;
  provider: string;
  model: string;
  baseUrl?: string;
  input?: unknown;
  output?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  startedAt: number;
  stream?: boolean;
  httpStatus?: number;
  error?: unknown;
};

/** Manual `$ai_generation` capture for providers called over plain fetch (no SDK wrapper). */
export function captureGeneration(generation: ManualGeneration): void {
  if (!posthogApp) return;
  try {
    const context = generation.context ?? requestContext.getStore();
    const traceId = context?.traceId ? safeId(context.traceId) : randomUUID();
    const distinctId = context?.distinctId || traceId;
    const failed = generation.error !== undefined;
    posthogApp.captureAi({
      distinctId,
      event: '$ai_generation',
      properties: {
        $ai_trace_id: traceId,
        $ai_session_id: context?.sessionId ? safeId(context.sessionId) : traceId,
        $ai_span_id: randomUUID(),
        $ai_model: generation.model,
        $ai_provider: generation.provider,
        ...(generation.baseUrl ? { $ai_base_url: generation.baseUrl } : {}),
        ...(generation.input !== undefined ? { $ai_input: generation.input } : {}),
        ...(generation.output ? { $ai_output_choices: [{ role: 'assistant', content: generation.output }] } : {}),
        ...(typeof generation.inputTokens === 'number' ? { $ai_input_tokens: generation.inputTokens } : {}),
        ...(typeof generation.outputTokens === 'number' ? { $ai_output_tokens: generation.outputTokens } : {}),
        $ai_latency: (Date.now() - generation.startedAt) / 1000,
        ...(generation.stream ? { $ai_stream: true } : {}),
        ...(generation.httpStatus ? { $ai_http_status: generation.httpStatus } : {}),
        ...(failed ? { $ai_is_error: true, $ai_error: generation.error instanceof Error ? generation.error.message : String(generation.error) } : {}),
        ...(context?.distinctId ? {} : { $process_person_profile: false }),
      },
    });
    scheduleAiFlush();
  } catch {
    // Analytics must never break an LLM call.
  }
}

export { scheduleAiFlush };
