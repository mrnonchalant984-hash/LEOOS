import { getGeminiApiKey, getGeminiClient } from './gemini-client.ts';
import { ModelProviderError, isProviderConfigured, recordModelHealth, resolveModel, type ModelMessage, type ModelProvider } from './model-catalog.ts';
import { FunctionCallingConfigMode, ThinkingLevel, type Content, type Part } from '@google/genai';
import { retryProviderRequest, retryStreamBeforeFirstChunk } from './provider-retry.ts';
import { createToolExecutionState, consumeProviderCall, executeToolOnce, type PendingToolCall, type ToolExecutionState } from './tool-execution-state.ts';
import { createToolExecutionBatches, isParallelSafeTool } from './tool-execution-batch.ts';
import { getGeminiSystemInstructionConfig } from '../bram/gemini-context-cache.ts';
import { validateToolInput, validatePublicPreviewUrl, validatePublicBrowserUrl, validateBrowserCheckIntent } from '../bram/guardrails.ts';

export { getDefaultTextModel, getModelProviderStatus, ModelProviderError, resolveModel } from './model-catalog.ts';
export type { ModelMessage, ModelProvider } from './model-catalog.ts';
export type TextGenerationRequest = {
  model: string;
  messages: ModelMessage[];
  signal?: AbortSignal;
  /** Per-provider-call timeout; shorter values leave room for controlled fallback in long-running routes. */
  providerTimeoutMs?: number;
  maxOutputTokens?: number;
  /** Builder requests fail explicitly rather than returning a response that still ended at MAX_TOKENS. */
  failOnMaxTokens?: boolean;
  /** Legacy internal reasoning budget, translated to Gemini 3 thinking levels. */
  thinkingBudget?: number;
  /** Bound multi-turn tool execution so a single chat request can finish inside the hosting request window. */
  maxToolTurns?: number;
  /** Skip the extra text-only provider call after a successful tool-only build. */
  skipToolResultSynthesis?: boolean;
  temperature?: number;
  reasoning?: { effort: 'low' | 'medium' | 'high' };
  /** Enable Gemini's grounded Google Search tool for current or explicitly researched questions. */
  webSearch?: boolean;
  /** Private, owner-verified image attachments for the current user turn. */
  images?: Array<{ mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; data: string }>;
  /** Shared across Gemini primary/fallback attempts so completed tool work is never discarded. */
  executionState?: ToolExecutionState;
  /** Records every upstream provider failure, including failures recovered by a later model. */
  onProviderError?: (diagnostic: { provider: ModelProvider; modelId: string; httpStatus: number; errorMessage: string }) => Promise<void> | void;
  /** Persists bounded provider conversation and pending tool state after each safe transition. */
  persistCheckpoint?: (snapshot: Record<string, unknown>) => Promise<void>;
  /** Internal reservation marker prevents nested stream/tool fallbacks from reserving twice. */
  spendReservationId?: string;
};
export type TextGenerationResult = {
  text: string;
  model: string;
  provider: ModelProvider;
  usage: { inputTokens: number; outputTokens: number; totalTokens: number; cachedInputTokens?: number } | null;
  toolCalls?: Array<{ name: string; success: boolean }>;
  sources?: Array<{ title?: string; uri: string }>;
};
export type AssistantTool = { name: string; description: string; inputSchema: Record<string, unknown> };
export type AssistantToolExecutor = (name: string, args: Record<string, unknown>, signal?: AbortSignal) => Promise<{ text: string; isError?: boolean }>;

export function isGoogleProviderFallbackEligible(provider: ModelProvider, status: number | null, message = '') {
  // A model-not-found 404 is model-specific: rotate to a verified catalog model.
  // Other 404s and INVALID_ARGUMENT (400) remain non-retryable configuration errors.
  const missingModel = status === 404 && /model.{0,40}(?:not found|does not exist|unknown)|(?:not found|does not exist).{0,40}model/i.test(message);
  const contextOverflow = status === 400 && /context.{0,32}(?:overflow|window|length|limit|budget)|(?:prompt|input|request).{0,32}(?:too long|too large|exceeds? (?:the )?(?:context|token)|token limit)|tool definitions?.{0,60}(?:exceed|overflow|budget|too large)|reserved provider context budget|maximum.{0,24}tokens/i.test(message);
  return provider === 'google' && (missingModel || contextOverflow || status === 408 || status === 429 || (status !== null && status >= 500));
}

const GEMINI_SCHEMA_KEYS = new Set([
  'type', 'description', 'nullable', 'enum', 'items', 'properties', 'required', 'propertyOrdering',
]);
const GEMINI_SCHEMA_UNIONS = ['anyOf', 'oneOf', 'allOf'] as const;

function isGeminiSchemaObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isGeminiNullSchema(value: unknown): boolean {
  if (!isGeminiSchemaObject(value)) return false;
  return value.type === 'null' ||
    (Array.isArray(value.type) && value.type.includes('null'));
}

function geminiKeyValueEntries(valueSchema: Record<string, unknown>): Record<string, unknown> {
  return {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        value: sanitizeGeminiFunctionSchema(valueSchema),
      },
      required: ['key', 'value'],
    },
  };
}

/** Convert arbitrary JSON Schema into Gemini's constrained function-declaration subset. */
export function sanitizeGeminiFunctionSchema(input: unknown): Record<string, unknown> {
  if (!isGeminiSchemaObject(input)) {
    return geminiKeyValueEntries({ type: 'string' });
  }

  let source = { ...input };
  let nullable = source.nullable === true;

  for (const unionKey of GEMINI_SCHEMA_UNIONS) {
    const branches = source[unionKey];
    if (!Array.isArray(branches)) continue;
    nullable ||= branches.some(isGeminiNullSchema);
    const selected = branches.find(branch => !isGeminiNullSchema(branch));
    delete source[unionKey];
    if (isGeminiSchemaObject(selected)) source = { ...source, ...selected };
  }

  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (!GEMINI_SCHEMA_KEYS.has(key)) continue;
    if (key === 'type' && Array.isArray(value)) {
      const types = value.filter((item): item is string => typeof item === 'string');
      const nonNull = types.find(type => type !== 'null');
      if (nonNull) output.type = nonNull;
      nullable ||= types.includes('null');
      continue;
    }
    if (key === 'properties' && isGeminiSchemaObject(value)) {
      output.properties = Object.fromEntries(Object.entries(value)
        .map(([name, child]) => [name, sanitizeGeminiFunctionSchema(child)]));
      continue;
    }
    if (key === 'items' && isGeminiSchemaObject(value)) {
      output.items = sanitizeGeminiFunctionSchema(value);
      continue;
    }
    if (key === 'required' && Array.isArray(value)) {
      output.required = value.filter((item): item is string => typeof item === 'string');
      continue;
    }
    // format and all unsupported JSON Schema keywords are intentionally omitted.
    output[key] = value;
  }

  if (nullable) output.nullable = true;

  if (output.type === 'object') {
    const properties = isGeminiSchemaObject(output.properties) ? output.properties : {};
    if (Object.keys(properties).length === 0) {
      const additional = source.additionalProperties;
      const valueSchema = isGeminiSchemaObject(additional) ? additional : { type: 'string' };
      return {
        ...geminiKeyValueEntries(valueSchema),
        ...(nullable ? { nullable: true } : {}),
      };
    }
    output.properties = properties;
    if (Array.isArray(output.required)) {
      const names = new Set(Object.keys(properties));
      output.required = (output.required as string[]).filter(name => names.has(name));
    }
  }
  return output;
}

export function getGeminiSamplingConfig(model: string, temperature: number) {
  return model.startsWith('gemini-4-') ? {} : { temperature: Math.max(0, Math.min(2, temperature)) };
}

function getGeminiThinkingConfig(request: TextGenerationRequest, model: string) {
  if (model.startsWith('gemini-4-') || request.thinkingBudget === undefined) return {};
  const budget = Math.max(0, Math.trunc(request.thinkingBudget));
  const thinkingLevel = budget <= 0 ? ThinkingLevel.MINIMAL
    : budget <= 1_024 ? ThinkingLevel.LOW
      : budget <= 4_096 || model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MEDIUM
        : ThinkingLevel.HIGH;
  return { thinkingConfig: { thinkingLevel } };
}

function normalizeUsage(inputTokens?: number | null, outputTokens?: number | null, cachedInputTokens?: number | null) {
  if (!Number.isFinite(inputTokens) || !Number.isFinite(outputTokens)) return null;
  const input = Math.max(0, Math.trunc(inputTokens || 0));
  const output = Math.max(0, Math.trunc(outputTokens || 0));
  return { inputTokens: input, outputTokens: output, totalTokens: input + output, cachedInputTokens: Math.max(0, Math.trunc(cachedInputTokens || 0)) };
}

async function getRawProviderResponseBody(error: unknown): Promise<unknown> {
  if (!error || typeof error !== 'object') return undefined;
  const candidate = error as Record<string, unknown>;
  const response = candidate.response && typeof candidate.response === 'object' ? candidate.response as Record<string, unknown> : null;
  const direct = candidate.responseBody ?? candidate.body ?? response?.data ?? response?.body ?? candidate.errorDetails ?? candidate.details;
  if (direct !== undefined) return direct;
  if (response && typeof response.clone === 'function') {
    try {
      const copy = (response.clone as () => { text?: () => Promise<string> }).call(response);
      if (typeof copy.text === 'function') return await copy.text();
    } catch { /* Retain structured SDK error details when a response stream is unavailable. */ }
  }
  return undefined;
}

function safeProviderDiagnostic(value: unknown) {
  return (value instanceof Error ? value.message : String(value || 'Unknown provider error'))
    .replace(/(?:Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(?:api[_-]?key|token|secret|password)\s*[:=]\s*[^\s,;]+/gi, '[REDACTED]')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 500);
}

async function withProviderError<T>(provider: ModelProvider, model: string, request: () => Promise<T>, signal?: AbortSignal, onProviderError?: TextGenerationRequest['onProviderError']): Promise<T> {
  const providerLabel = provider === 'google' ? 'Gemini' : provider === 'xai' ? 'xAI Grok' : 'Groq';
  try {
    const result = await retryProviderRequest(request, { signal, maxAttempts: 1, baseDelayMs: 400, maxDelayMs: 1_800 });
    recordModelHealth(model, true);
    return result;
  } catch (error) {
    const candidate = error && typeof error === 'object' ? error as { status?: unknown; statusCode?: unknown } : {};
    const status = error instanceof ModelProviderError ? error.statusCode
      : typeof candidate.status === 'number' ? candidate.status
        : typeof candidate.statusCode === 'number' ? candidate.statusCode : null;
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    const safeStatus = status && status >= 400 && status <= 599 ? status : /timeout|timed out|aborterror|aborted/.test(message) ? 504 : 502;
    recordModelHealth(model, false, safeStatus);
    if (error instanceof ModelProviderError) throw error;
    const cause = safeStatus === 401 || safeStatus === 403 ? 'rejected the configured credential or denied model access'
      : safeStatus === 400 ? 'rejected the request parameters'
        : safeStatus === 404 ? 'could not find the configured model'
          : safeStatus === 429 ? 'reached a rate or quota limit'
            : safeStatus >= 500 ? 'is temporarily unavailable'
              : 'rejected the generation request';
    const diagnostic = safeProviderDiagnostic(error);
    const fallbackEligible = isGoogleProviderFallbackEligible(provider, safeStatus, diagnostic);
    const rawResponseBody = await getRawProviderResponseBody(error);
    const providerDiagnostic = { provider, modelId: model, httpStatus: safeStatus, errorMessage: diagnostic };
    console.error(JSON.stringify({ event: 'bram.provider.request_failed', provider, model, status_code: safeStatus, error_type: error instanceof Error ? error.name : 'unknown', upstream_error: diagnostic }));
    try { await onProviderError?.(providerDiagnostic); }
    catch (telemetryError) { console.warn('Bram provider error telemetry callback failed.', { provider, model, reason: safeProviderDiagnostic(telemetryError) }); }
    throw new ModelProviderError(`${providerLabel} model ${model} ${safeStatus === 504 ? 'timed out before completing the request' : cause} (HTTP ${safeStatus}). ${safeStatus === 504 ? 'Retry once; if it repeats, reduce the request size.' : safeStatus === 400 ? 'The request parameters or function schema must be corrected.' : 'Check the model ID, provider key, and quota.'} Upstream detail: ${diagnostic}`, safeStatus, fallbackEligible, providerDiagnostic, rawResponseBody, error);
  }
}

function isProviderMessage(message: ModelMessage): message is { role: 'user' | 'assistant'; content: string } {
  return message.role === 'user' || message.role === 'assistant';
}

function asProviderMessages(messages: ModelMessage[]) {
  return messages.filter(isProviderMessage).map(message => ({ role: message.role, content: message.content.trim() })).filter(message => message.content.length > 0);
}

function providerContents(messages: ModelMessage[], images: TextGenerationRequest['images'] = []): Content[] {
  // Gemini requires alternating user/model turns. Coalesce adjacent messages
  // of either role, discard orphaned leading model turns, and expose only text
  // content plus the provider role to the Gemini SDK.
  const normalizedMessages = asProviderMessages(messages).reduce<Array<{ role: 'user' | 'assistant'; content: string }>>((turns, message) => {
    const previous = turns[turns.length - 1];
    if (previous?.role === message.role) previous.content += '\n\n' + message.content;
    else turns.push({ ...message });
    return turns;
  }, []);
  while (normalizedMessages[0]?.role === 'assistant') normalizedMessages.shift();
  const lastUserIndex = images.length ? normalizedMessages.map(item => item.role).lastIndexOf('user') : -1;
  return normalizedMessages.map((message, index) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [
      { text: message.content },
      ...(index === lastUserIndex ? images.map(image => ({ inlineData: { mimeType: image.mimeType, data: image.data } })) : []),
    ],
  }));
}

/**
 * Completed tool-call turns are useful execution history but must not be replayed
 * as live Gemini function calls on a later continuation. Keep readable text,
 * discard functionCall/functionResponse parts, and restore strict user/model
 * alternation. Pending calls are deliberately handled by the checkpoint recovery
 * path and are never passed through this completed-history compactor.
 */
export function normalizeCompletedGeminiConversation(contents: Content[], toolResults: ToolExecutionState['toolResults']): Content[] {
  const turns: Content[] = [];
  const removedToolNames = new Set<string>();
  const removedSavedPaths = new Set<string>();
  for (const item of contents) {
    if (!item || (item.role !== 'user' && item.role !== 'model') || !Array.isArray(item.parts)) continue;
    for (const part of item.parts) {
      const call = part.functionCall;
      const response = part.functionResponse;
      if (typeof call?.name === 'string') removedToolNames.add(call.name);
      if (typeof response?.name === 'string') removedToolNames.add(response.name);
      const responseBody = response?.response && typeof response.response === 'object' ? response.response as Record<string, unknown> : {};
      let verifiedResponse = responseBody;
      if (typeof responseBody.result === 'string') {
        try { const parsed = JSON.parse(responseBody.result); if (parsed && typeof parsed === 'object') verifiedResponse = parsed as Record<string, unknown>; }
        catch { /* Do not replay raw provider tool results. */ }
      }
      for (const key of ['verified_files', 'saved_files']) {
        const values = verifiedResponse[key];
        if (Array.isArray(values)) for (const value of values) if (typeof value === 'string') removedSavedPaths.add(value.slice(0, 160));
      }
    }
    const rawText = item.parts
      .filter(part => !part.functionCall && !part.functionResponse && typeof part.text === 'string' && part.text.trim())
      .map(part => part.text!.trim()).join('\n\n');
    if (!rawText) continue;
    const limit = item.role === 'user' ? 12_000 : 3_000;
    const text = rawText.length > limit
      ? '[Earlier message compacted to preserve active project context.]\n\n' + rawText.slice(-limit + 68)
      : rawText;
    const previous = turns[turns.length - 1];
    if (previous?.role === item.role) {
      const merged = [...(previous.parts || []).map(part => part.text || ''), text].filter(Boolean).join('\n\n');
      previous.parts = [{ text: merged.length > limit ? merged.slice(-limit) : merged }];
    } else turns.push({ role: item.role, parts: [{ text }] });
  }
  while (turns[0]?.role === 'model') turns.shift();
  const completed = toolResults.slice(-20).map(result => {
    let savedPaths: string[] = [];
    try {
      const payload = JSON.parse(result.result) as Record<string, unknown>;
      const values = payload.verified_files ?? payload.saved_files;
      if (Array.isArray(values)) savedPaths = values.filter((value): value is string => typeof value === 'string').slice(0, 30);
    } catch { /* Tool output is intentionally omitted from future prompts. */ }
    const isSave = ['save_project_files', 'write_workspace_source_file'].includes(result.tool_name);
    return '- ' + result.tool_name + ': ' + (result.success ? 'completed' : 'failed') +
      (isSave && result.success && savedPaths.length ? '; saved files: ' + savedPaths.join(', ') : '');
  }).join('\n');
  const names = [...removedToolNames].slice(0, 12);
  const pathSummary = [...removedSavedPaths].slice(0, 40);
  const summaryText = names.length || completed || pathSummary.length
    ? ['Summary of completed operations from the earlier build turn (do not repeat these operations):',
      names.length ? 'Tool turns compacted: ' + names.join(', ') : '',
      pathSummary.length ? 'Saved project file paths: ' + pathSummary.join(', ') : '',
      completed].filter(Boolean).join('\n')
    : '';
  if (summaryText) {
    const summaryPart: Part = { text: summaryText.slice(0, 4_000) };
    const last = turns[turns.length - 1];
    if (last?.role === 'user') last.parts = [...(last.parts || []), summaryPart];
    else turns.push({ role: 'user', parts: [summaryPart] });
  }
  const maxHistoryChars = 36_000;
  const maxHistoryTurns = 24;
  while (turns.length > maxHistoryTurns) turns.shift();
  let totalChars = turns.reduce((sum, turn) => sum + (turn.parts || []).reduce((n, part) => n + (part.text?.length || 0), 0), 0);
  while (turns.length > 2 && totalChars > maxHistoryChars) {
    const removed = turns.shift()!;
    totalChars -= (removed.parts || []).reduce((n, part) => n + (part.text?.length || 0), 0);
  }
  while (turns[0]?.role === 'model') turns.shift();
  return turns;
}

export function appendCurrentGeminiUserTurn(contents: Content[], requestMessages: ModelMessage[], images: TextGenerationRequest['images'] = []) {
  const userTurns = providerContents(requestMessages, images).filter(turn => turn.role === 'user');
  const incoming = userTurns[userTurns.length - 1];
  if (!incoming) return contents;
  const incomingText = (incoming.parts || []).filter(part => typeof part.text === 'string').map(part => part.text || '').join('\n').trim();
  if (!incomingText) return contents;
  const next = [...contents];
  const lastUser = [...next].reverse().find(turn => turn.role === 'user');
  const lastUserText = (lastUser?.parts || []).filter(part => typeof part.text === 'string').map(part => part.text || '').join('\n').trim();
  if (lastUserText.endsWith(incomingText)) return next;
  if (next[next.length - 1]?.role === 'user') {
    next[next.length - 1].parts = [...(next[next.length - 1].parts || []), ...(incoming.parts || [])];
  } else {
    next.push({ role: 'user', parts: [...(incoming.parts || [])] });
  }
  return next;
}

export function toolArguments(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  let serialized: string;
  try { serialized = JSON.stringify(value); } catch { return null; }
  if (Buffer.byteLength(serialized, 'utf8') > 512 * 1024) return null;
  return value as Record<string, unknown>;
}

export function compactToolResultForModel(rawText: string, maxChars = 12_000): string {
  const text = String(rawText ?? '');
  if (text.length <= maxChars) return text;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const source = parsed as Record<string, unknown>;
      const preserved: Record<string, unknown> = {};
      for (const key of ['success', 'persisted', 'readback_verified', 'projectId', 'project_id', 'files_saved', 'verified_files', 'verified_path', 'revision', 'deployment_url', 'liveUrl', 'error', 'code']) if (key in source) preserved[key] = source[key];
      const compact = JSON.stringify({ ...preserved, truncated: true, original_chars: text.length });
      if (compact.length <= maxChars) return compact;
    }
  } catch { /* Non-JSON output is safely clipped below. */ }
  return text.slice(0, maxChars);
}

async function executeProviderTool(
  name: string,
  input: unknown,
  tools: AssistantTool[],
  executeTool: AssistantToolExecutor,
  signal?: AbortSignal,
  state?: ToolExecutionState,
  maxExecutions = 6,
) {
  const executionState = state || createToolExecutionState('untracked');
  const safeSummary = (value: unknown) => (value instanceof Error ? value.message : String(value || 'Unknown tool error'))
    .replace(/(?:Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(?:api[_-]?key|token|secret|password)\s*[:=]\s*[^\s,;]+/gi, '[REDACTED]')
    .slice(0, 400);
  const failed = (message: string) => {
    executionState.toolResults.push({ tool_name: name, success: false, result: message.slice(0, 12_000) });
    console.error(JSON.stringify({ event: 'bram.tool.execution', request_id: executionState.requestId, tool_name: name, status: 'failed', error_summary: safeSummary(message) }));
    return { text: message, isError: true };
  };
  if (signal?.aborted) return failed('Agent execution timed out or was cancelled. No tool call was started.');
  const args = toolArguments(input);
  if (!args) return failed('Tool arguments must be a JSON object no larger than 512 KB.');
  const tool = tools.find(item => item.name === name);
  if (!tool) return failed('A requested capability is not available for this request. Please retry with a supported action.');
  const schemaResult = validateToolInput(tool.inputSchema, args);
  if (!schemaResult.ok) return failed('Tool arguments failed schema validation: ' + schemaResult.errors.slice(0, 4).join('; '));
  if (name === 'bram_computer_use') {
    const rawUrl = typeof args.url === 'string' ? args.url : undefined;
    if (rawUrl && !validatePublicBrowserUrl(rawUrl)) return failed('Computer Use requires a public DNS website URL; private, local, IP-literal, and non-standard-port targets are blocked.');
    const browserIntent = validateBrowserCheckIntent(JSON.stringify(args));
    if (!browserIntent.ok) return failed(browserIntent.reason);
  } else if (/browser_check/i.test(name)) {
    const rawUrl = Object.values(args).find(value => typeof value === 'string' && /^https?:\/\//i.test(value)) as string | undefined;
    if (rawUrl && !validatePublicPreviewUrl(rawUrl)) return failed('Browser checks are restricted to public Braverton preview URLs.');
    const browserIntent = validateBrowserCheckIntent(JSON.stringify(args));
    if (!browserIntent.ok) return failed(browserIntent.reason);
  }
  const retrySafe = name === 'web_research' || /(?:^|_)(?:get|list|read|search|inspect|fetch|check|lookup|find|view|load|query|compare)(?:_|$)/i.test(name);
  const toolStartedAt = Date.now();
  try {
    const result = await executeToolOnce(executionState, name, args, () => executeTool(name, args, signal), maxExecutions, retrySafe);
    console.info(JSON.stringify({
      event: 'bram.tool.execution',
      request_id: executionState.requestId,
      tool_name: name,
      status: result.isError ? 'failed' : 'succeeded',
      duration_ms: Date.now() - toolStartedAt,
      ...(result.isError ? { error_summary: safeSummary(result.text) } : {}),
    }));
    return result;
  } catch (error) {
    const safeError = safeSummary(error);
    const result = { text: 'Tool failed: ' + safeError, isError: true };
    if (!executionState.toolResults.some(item => item.tool_name === name && item.result === result.text)) {
      executionState.toolResults.push({ tool_name: name, success: false, result: result.text.slice(0, 12_000) });
    }
    console.error(JSON.stringify({
      event: 'bram.tool.execution',
      request_id: executionState.requestId,
      tool_name: name,
      status: 'failed',
      duration_ms: Date.now() - toolStartedAt,
      error_type: error instanceof Error ? error.name : 'unknown',
      error_summary: safeSummary(error),
    }));
    return result;
  }
}


type GroqChatMessage = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string | null; tool_call_id?: string; tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> };
type GroqChatResponse = {
  choices?: Array<{ message?: { content?: string | null; tool_calls?: Array<{ id: string; function?: { name?: string; arguments?: string } }> } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

function groqMessages(messages: ModelMessage[]): GroqChatMessage[] {
  return messages.map(message => ({
    role: message.role === 'developer' ? 'system' : message.role,
    content: message.content,
  }));
}

async function groqChatCompletion(
  model: string,
  messages: GroqChatMessage[],
  options: { maxOutputTokens: number; temperature: number; reasoning?: TextGenerationRequest['reasoning']; tools?: AssistantTool[]; requiredToolName?: string },
  signal?: AbortSignal,
  onProviderError?: TextGenerationRequest['onProviderError'],
  provider: 'groq' | 'xai' = 'groq',
): Promise<GroqChatResponse> {
  const isXai = provider === 'xai';
  const apiKey = isXai ? (process.env.XAI_API_KEY?.trim() || process.env.GROK_API_KEY?.trim()) : process.env.GROQ_API_KEY?.trim();
  const endpoint = isXai ? 'https://api.x.ai/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions';
  const providerLabel = isXai ? 'xAI Grok' : 'Groq';
  if (!apiKey) throw new ModelProviderError(`${providerLabel} fallback is not configured. Set ${isXai ? 'XAI_API_KEY' : 'GROQ_API_KEY'} on the server.`, 503);
  try {
    const response = await retryProviderRequest(async () => {
      const result = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          model,
          messages,
          ...(isXai ? { max_tokens: options.maxOutputTokens } : { max_completion_tokens: options.maxOutputTokens }),
          temperature: options.temperature,
          ...(options.reasoning && model.startsWith('openai/gpt-oss-') ? { reasoning_effort: options.reasoning.effort } : {}),
          ...(options.tools?.length ? {
            tools: options.tools.map(tool => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.inputSchema } })),
            tool_choice: options.requiredToolName
              ? { type: 'function', function: { name: options.requiredToolName } }
              : 'auto',
          } : {}),
        }),
      });
      const payload = await result.json().catch(() => ({})) as GroqChatResponse & { error?: { message?: string } };
      if (!result.ok) {
        const upstreamError = safeProviderDiagnostic(payload.error?.message || `HTTP ${result.status}`);
        const providerDiagnostic = { provider, modelId: model, httpStatus: result.status, errorMessage: upstreamError };
        console.error(JSON.stringify({ event: 'bram.provider.request_failed', provider, model, status_code: result.status, upstream_error: upstreamError }));
        try { await onProviderError?.(providerDiagnostic); }
        catch (telemetryError) { console.warn('Bram provider error telemetry callback failed.', { provider, model, reason: safeProviderDiagnostic(telemetryError) }); }
        throw new ModelProviderError(`${providerLabel} model ${model} request failed (HTTP ${result.status}): ${upstreamError}`, result.status, false, providerDiagnostic);
      }
      return payload;
    }, { signal, maxAttempts: 1, baseDelayMs: 400, maxDelayMs: 1_800 });
    recordModelHealth(model, true);
    return response;
  } catch (error) {
    const candidate = error && typeof error === 'object' ? error as { status?: unknown; statusCode?: unknown } : {};
    const status = error instanceof ModelProviderError ? error.statusCode
      : typeof candidate.status === 'number' ? candidate.status
        : typeof candidate.statusCode === 'number' ? candidate.statusCode : 502;
    const safeStatus = status >= 400 && status <= 599 ? status : 502;
    recordModelHealth(model, false, safeStatus);
    if (error instanceof ModelProviderError) throw error;
    const diagnostic = safeProviderDiagnostic(error);
    const providerDiagnostic = { provider, modelId: model, httpStatus: safeStatus, errorMessage: diagnostic };
    try { await onProviderError?.(providerDiagnostic); }
    catch (telemetryError) { console.warn('Bram provider error telemetry callback failed.', { provider, model, reason: safeProviderDiagnostic(telemetryError) }); }
    throw new ModelProviderError(`${providerLabel} model ${model} could not complete the request (HTTP ${safeStatus}): ${diagnostic}`, safeStatus, false, providerDiagnostic);
  }
}

function groqUsage(response: GroqChatResponse) {
  return normalizeUsage(response.usage?.prompt_tokens, response.usage?.completion_tokens);
}

async function generateGroqText(request: TextGenerationRequest, model: string, provider: 'groq' | 'xai' = 'groq'): Promise<TextGenerationResult> {
  if (request.images?.length) throw new ModelProviderError('The selected Groq fallback does not support image attachments. Retry with a text-only request.', 400);
  if (request.webSearch) throw new ModelProviderError('Live web search is not available on the Groq fallback route.', 400);
  const maxOutputTokens = Math.max(64, Math.min(20_000, Math.trunc(request.maxOutputTokens || 3072)));
  const temperature = Math.max(0, Math.min(2, request.temperature ?? 0.3));
  const system = request.messages.filter(message => message.role === 'system' || message.role === 'developer').map(message => message.content).join('\n\n');
  const messages = groqMessages(request.messages);
  if (system && !messages.some(message => message.role === 'system')) messages.unshift({ role: 'system', content: system });
  const response = await groqChatCompletion(model, messages, { maxOutputTokens, temperature, reasoning: request.reasoning }, request.signal, request.onProviderError, provider);
  const text = (response.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new ModelProviderError(`${provider === 'xai' ? 'xAI Grok' : 'Groq'} model ${model} returned an empty response.`, 502);
  return { text, model, provider, usage: groqUsage(response), toolCalls: [] };
}

async function generateGroqTextWithTools(
  request: TextGenerationRequest & { tools: AssistantTool[]; executeTool: AssistantToolExecutor; maxToolCalls?: number; requiredToolName?: string; requiredToolSequence?: string[] },
  model: string,
  provider: 'groq' | 'xai' = 'groq',
): Promise<TextGenerationResult> {
  if (!request.tools.length) return generateGroqText(request, model, provider);
  if (request.images?.length) throw new ModelProviderError('The selected Groq fallback does not support image attachments. Retry with a text-only request.', 400);
  if (request.webSearch) throw new ModelProviderError('Live web search is not available on the Groq fallback route.', 400);
  if (request.requiredToolName && !request.tools.some(tool => tool.name === request.requiredToolName)) {
    throw new ModelProviderError('The selected tool is not available for this request.', 400);
  }
  const executionState = request.executionState || createToolExecutionState('untracked');
  const requiredToolNames = [...new Set([...(request.requiredToolSequence || []), ...(request.requiredToolName ? [request.requiredToolName] : [])])];
  if (requiredToolNames.some(name => !request.tools.some(tool => tool.name === name))) throw new ModelProviderError('A required project tool is not available for this request.', 400);
  const nextRequiredToolName = () => requiredToolNames.find(name => !executionState.toolResults.some(result => result.tool_name === name && result.success));
  const messages: GroqChatMessage[] = groqMessages(request.messages);
  if (executionState.toolResults.length && !messages.some(item => item.role === 'tool')) {
    const completed = executionState.toolResults.slice(-15).map(item => `- ${item.tool_name} (${item.success ? 'succeeded' : 'failed'}): ${item.result.slice(0, 1200)}`).join('\n');
    messages.push({ role: 'system', content: `Completed tool results from earlier in this request. Do not repeat completed writes:\n${completed}` });
  }
  const system = request.messages.filter(message => message.role === 'system' || message.role === 'developer').map(message => message.content).join('\n\n');
  if (system && !messages.some(message => message.role === 'system')) messages.unshift({ role: 'system', content: system });
  const maxOutputTokens = Math.max(64, Math.min(20_000, Math.trunc(request.maxOutputTokens || 3072)));
  const temperature = Math.max(0, Math.min(2, request.temperature ?? 0.3));
  const maxTurns = Math.max(1, Math.min(12, Math.trunc(request.maxToolTurns || 12)));
  const maxCalls = Math.max(1, Math.min(24, Math.trunc(request.maxToolCalls || 16)));
  let finalText = '';
  let usageInput = 0;
  let usageOutput = 0;
  let usageReported = false;
  let requiredToolRetryCount = 0;
  const persist = async (phase: string) => {
    executionState.conversation = messages;
    if (request.persistCheckpoint) await request.persistCheckpoint({
      version: 1, phase, conversation: messages, toolResults: executionState.toolResults.slice(-40),
      pendingToolCalls: executionState.pendingToolCalls, providerCalls: executionState.providerCalls,
      toolCallCount: executionState.toolCallCount,
    });
  };
  for (let turn = 0; turn < maxTurns; turn += 1) {
    if (!consumeProviderCall(executionState, 24)) throw new ModelProviderError('Bram reached the bounded provider-continuation limit. Completed tool results were preserved.', 503);
    const response = await groqChatCompletion(model, messages, {
      maxOutputTokens, temperature, reasoning: request.reasoning,
      tools: request.tools,
      requiredToolName: nextRequiredToolName(),
    }, request.signal, request.onProviderError, provider);
    if (response.usage) {
      usageReported = true;
      usageInput += response.usage.prompt_tokens || 0;
      usageOutput += response.usage.completion_tokens || 0;
    }
    const assistant = response.choices?.[0]?.message;
    const calls = assistant?.tool_calls || [];
    if (!calls.length) {
      const requiredTool = nextRequiredToolName();
      if (requiredTool && requiredToolRetryCount < 1) {
        requiredToolRetryCount += 1;
        messages.push({ role: 'user', content: `The required operation ${requiredTool} has not run yet. Call that exact registered function now with valid arguments. Do not answer or claim completion before the required tool returns.` });
        await persist('required_tool_call_retry');
        continue;
      }
      finalText = (assistant?.content || '').trim();
      break;
    }
    requiredToolRetryCount = 0;
    messages.push({ role: 'assistant', content: assistant?.content || null, tool_calls: calls.map(call => ({
      id: call.id, type: 'function' as const, function: { name: call.function?.name || '', arguments: call.function?.arguments || '{}' },
    })) } as unknown as GroqChatMessage);
    executionState.pendingToolCalls = calls.map(call => {
      let args: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(call.function?.arguments || '{}');
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed;
      } catch { /* Invalid JSON becomes an empty object and is rejected by tool validation. */ }
      const name = call.function?.name || '';
      return { id: call.id, name, args, retrySafe: isParallelSafeTool(name), status: 'pending' as const };
    });
    await persist('tool_calls_received');
    for (const batch of createToolExecutionBatches([...executionState.pendingToolCalls], 3)) {
      for (const pending of batch) pending.status = 'running';
      await persist(batch.length > 1 ? 'parallel_tools_running' : 'tool_running');
      const results = await Promise.all(batch.map(pending =>
        executeProviderTool(pending.name, pending.args, request.tools, request.executeTool, request.signal, executionState, maxCalls),
      ));
      for (let index = 0; index < batch.length; index += 1) {
        const pending = batch[index];
        const result = results[index];
        messages.push({ role: 'tool', tool_call_id: pending.id || '', content: result.text.slice(0, 12_000) });
        executionState.pendingToolCalls.shift();
      }
      await persist(batch.length > 1 ? 'parallel_tool_results_saved' : 'tool_result_saved');
    }
    await persist('tool_turn_recovered');
  }
  const missingRequiredTool = requiredToolNames.find(name => !executionState.toolResults.some(result => result.tool_name === name && result.success));
  if (missingRequiredTool) {
    throw new ModelProviderError(`The required project step ${missingRequiredTool} was not completed successfully.`, 422);
  }
  if (!finalText && executionState.toolResults.length) {
    if (!consumeProviderCall(executionState, 24)) throw new ModelProviderError('Bram preserved completed tool results but reached its provider-continuation limit.', 503);
    const response = await groqChatCompletion(model, messages, { maxOutputTokens, temperature: 0.2, reasoning: request.reasoning }, request.signal, request.onProviderError, provider);
    finalText = (response.choices?.[0]?.message?.content || '').trim();
    if (response.usage) {
      usageReported = true;
      usageInput += response.usage.prompt_tokens || 0;
      usageOutput += response.usage.completion_tokens || 0;
    }
  }
  if (!finalText) throw new ModelProviderError(`${provider === 'xai' ? 'xAI Grok' : 'Groq'} model ${model} executed tools but could not produce a final answer.`, 502);
  return {
    text: finalText, model, provider,
    usage: usageReported ? normalizeUsage(usageInput, usageOutput) : null,
    toolCalls: executionState.toolResults.map(result => ({ name: result.tool_name, success: result.success })),
  };
}

async function generateTextWithToolsUnchecked(
  request: TextGenerationRequest & { tools: AssistantTool[]; executeTool: AssistantToolExecutor; maxToolCalls?: number; requiredToolName?: string; requiredToolSequence?: string[] },
): Promise<TextGenerationResult> {
  const resolved = resolveModel(request.model);
  if (resolved.provider === 'groq' || resolved.provider === 'xai') return generateGroqTextWithTools(request, resolved.model, resolved.provider);
  // Gemini remains the primary provider; Groq is enabled only through the approved fallback registry.
  if (resolved.provider !== 'google') {
    throw new ModelProviderError('Only Gemini model execution is enabled. Configure GEMINI_API_KEY.', 503);
  }
  if (!request.tools.length) return generateText(request);
  if (request.requiredToolName && !request.tools.some(tool => tool.name === request.requiredToolName)) {
    throw new ModelProviderError('The selected tool is not available for this request.', 400);
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY on the server.', 503);
  const providerTimeoutMs = Number.isFinite(request.providerTimeoutMs)
    ? Math.max(5_000, Math.min(60_000, Math.trunc(request.providerTimeoutMs!)))
    : 60_000;
  const client = getGeminiClient(apiKey, providerTimeoutMs);
  const system = request.messages.filter(message => message.role === 'system' || message.role === 'developer').map(message => message.content).join('\n\n');
  const systemConfig = await getGeminiSystemInstructionConfig(resolved.model, system);
  const executionState = request.executionState || createToolExecutionState('untracked');
  const requiredToolNames = [...new Set([...(request.requiredToolSequence || []), ...(request.requiredToolName ? [request.requiredToolName] : [])])];
  if (requiredToolNames.some(name => !request.tools.some(tool => tool.name === name))) throw new ModelProviderError('A required project tool is not available for this request.', 400);
  const nextRequiredToolName = () => requiredToolNames.find(name => !executionState.toolResults.some(result => result.tool_name === name && result.success));
  const contents: Content[] = Array.isArray(executionState.conversation)
    ? executionState.pendingToolCalls.length || executionState.pendingResultParts.length
      ? executionState.conversation as Content[]
      : appendCurrentGeminiUserTurn(
          normalizeCompletedGeminiConversation(executionState.conversation as Content[], executionState.toolResults),
          request.messages,
          request.images,
        )
    : providerContents(request.messages, request.images);
  const definitions = request.tools.map(tool => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: sanitizeGeminiFunctionSchema(tool.inputSchema),
  }));
  const maxCalls = Math.max(1, Math.min(24, Math.trunc(request.maxToolCalls || 16)));
  const maxTurns = Math.max(1, Math.min(12, Math.trunc(request.maxToolTurns || 12)));
  let callsMade = executionState.toolCallCount;
  let toolErrors = executionState.toolResults.filter(item => !item.success).length;

  let finalText = '';
  const persistCheckpoint = async (phase: string) => {
    executionState.conversation = contents;
    if (!request.persistCheckpoint) return;
    await request.persistCheckpoint({
      version: 1, phase, conversation: contents,
      toolResults: executionState.toolResults.slice(-40),
      pendingToolCalls: executionState.pendingToolCalls,
      pendingResultParts: executionState.pendingResultParts,
      providerCalls: executionState.providerCalls,
      toolCallCount: executionState.toolCallCount,
    });
  };
  const functionResponse = (call: PendingToolCall, result: { text: string; isError?: boolean }): Part => ({
    functionResponse: {
      name: call.name,
      ...(call.id ? { id: call.id } : {}),
      response: { result: compactToolResultForModel(result.text), is_error: Boolean(result.isError) },
    },
  });
  const recoverPendingToolCalls = async () => {
    if (!executionState.pendingToolCalls.length) return;
    const resultParts = executionState.pendingResultParts as Part[];
    while (executionState.pendingToolCalls.length) {
      const batch = createToolExecutionBatches([...executionState.pendingToolCalls], 3)[0];
      const recovered = await Promise.all(batch.map(async pending => {
        const wasRunning = pending.status === 'running';
        if (wasRunning && !pending.retrySafe) {
          executionState.toolCallCount += 1;
          const interrupted = { text: 'This operation was interrupted after it started. Bram did not repeat it because it may already have completed. Check the operation status before requesting another attempt.', isError: true };
          executionState.toolResults.push({ tool_name: pending.name, success: false, result: interrupted.text });
          return interrupted;
        }
        pending.status = 'running';
        return null;
      }));
      if (recovered.some(result => result === null)) {
        await persistCheckpoint(batch.length > 1 ? 'parallel_tools_running' : 'tool_running');
      }
      const results = await Promise.all(batch.map((pending, index) =>
        Promise.resolve(recovered[index] || executeProviderTool(pending.name, pending.args, request.tools, request.executeTool, request.signal, executionState, maxCalls)),
      ));
      for (let index = 0; index < batch.length; index += 1) {
        const pending = batch[index];
        const result = results[index];
        if (result.isError) toolErrors += 1;
        callsMade += 1;
        resultParts.push(functionResponse(pending, result));
        executionState.pendingToolCalls.shift();
      }
      executionState.pendingResultParts = resultParts;
      await persistCheckpoint(batch.length > 1 ? 'parallel_tool_results_saved' : 'tool_result_saved');
    }
    contents.push({ role: 'user', parts: resultParts });
    executionState.pendingResultParts = [];
    await persistCheckpoint('tool_turn_recovered');
  };
  await persistCheckpoint('provider_ready');
  await recoverPendingToolCalls();
  const temperature = Math.max(0, Math.min(2, request.temperature ?? 0.3));
  const maxOutputTokens = Math.max(64, Math.min(20_000, Math.trunc(request.maxOutputTokens || 3072)));
  let cachedContentTokens = 0;
  const addUsage = (response: { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number } | null }) => {
    const usage = response.usageMetadata;
    if (usage?.cachedContentTokenCount) cachedContentTokens += usage.cachedContentTokenCount;
    if (usage?.promptTokenCount !== undefined && usage.candidatesTokenCount !== undefined) {
      executionState.usageReported = true;
      executionState.inputTokens += usage.promptTokenCount;
      executionState.outputTokens += usage.candidatesTokenCount;
    }
  };

  let continuationRetried = false;
  let requiredToolRetryCount = 0;
  for (let turn = 0; turn < maxTurns; turn += 1) {
    if (!consumeProviderCall(executionState, 24)) throw new ModelProviderError('Bram reached the bounded provider-continuation limit. Completed tool results were preserved; retry with a shorter request.', 503);
    let response: Awaited<ReturnType<typeof client.models.generateContent>>;
    try {
      response = await withProviderError('google', resolved.model, () => client.models.generateContent({
        model: resolved.model,
        contents,
        config: {
          maxOutputTokens,
          ...getGeminiSamplingConfig(resolved.model, temperature),
          ...(request.signal ? { abortSignal: request.signal } : {}),
          ...systemConfig,
          ...getGeminiThinkingConfig(request, resolved.model),
          tools: [{ functionDeclarations: definitions }],
          ...(nextRequiredToolName() ? { toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY, allowedFunctionNames: [nextRequiredToolName()!] } } } : {}),
        },
      }), request.signal, request.onProviderError);
    } catch (providerError) {
      if (continuationRetried || request.signal?.aborted) throw providerError;
      continuationRetried = true;
      if (executionState.toolResults.length && !nextRequiredToolName()) {
        const recovery = await withProviderError('google', resolved.model, () => client.models.generateContent({
          model: resolved.model,
          contents: [...contents, { role: 'user', parts: [{ text: 'Write a concise, friendly answer using only the work and results already recorded above. Do not call tools or repeat any actions.' }] }],
          config: { maxOutputTokens: Math.min(maxOutputTokens, 4096), ...getGeminiSamplingConfig(resolved.model, 0.2), ...(request.signal ? { abortSignal: request.signal } : {}), ...systemConfig, ...getGeminiThinkingConfig(request, resolved.model) },
        }), request.signal, request.onProviderError);
        addUsage(recovery);
        finalText = (recovery.text || recovery.candidates?.[0]?.content?.parts?.filter(part => typeof part.text === 'string').map(part => part.text || '').join('') || '').trim();
        break;
      }
      response = await withProviderError('google', resolved.model, () => client.models.generateContent({
        model: resolved.model,
        contents,
        config: {
          maxOutputTokens,
          ...getGeminiSamplingConfig(resolved.model, temperature),
          ...(request.signal ? { abortSignal: request.signal } : {}),
          ...systemConfig,
          ...getGeminiThinkingConfig(request, resolved.model),
          tools: [{ functionDeclarations: definitions }],
          ...(nextRequiredToolName() ? { toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY, allowedFunctionNames: [nextRequiredToolName()!] } } } : {}),
        },
      }), request.signal, request.onProviderError);
    }
    addUsage(response);
    const candidate = response.candidates?.[0];
    // Preserve Gemini's complete raw model turn, including thoughtSignature and
    // thought metadata attached to function-call parts in Gemini 3.x responses.
    const rawModelContent = candidate?.content;
    const parts: Part[] = rawModelContent?.parts || [];
    const text = parts.filter(part => typeof part.text === 'string').map(part => part.text || '').join('').trim();
    const calls = parts.filter(part => part.functionCall).map(part => part.functionCall!).filter(call => typeof call.name === 'string');

    if (candidate?.finishReason === 'MAX_TOKENS' && !calls.length && !nextRequiredToolName()) {
      if (request.signal?.aborted) throw new ModelProviderError('The response was interrupted before it could continue.', 504);
      const continuationParts = [text].filter(Boolean);
      if (rawModelContent) contents.push(rawModelContent);
      let continuationFinishReason: string | undefined = candidate.finishReason;
      let continuationCount = 0;
      while (continuationFinishReason === 'MAX_TOKENS' && continuationCount < 3 && !request.signal?.aborted) {
        continuationCount += 1;
        contents.push({ role: 'user', parts: [{ text: 'Continue the answer from exactly where it stopped. Do not repeat earlier content. Preserve all requirements and finish the remaining work.' }] });
        executionState.conversation = contents;
        await persistCheckpoint('response_continuation_requested');
        const continuation = await withProviderError('google', resolved.model, () => client.models.generateContent({
          model: resolved.model,
          contents,
          config: { maxOutputTokens: Math.min(maxOutputTokens, 4096), ...getGeminiSamplingConfig(resolved.model, 0.2), ...(request.signal ? { abortSignal: request.signal } : {}), ...systemConfig, ...getGeminiThinkingConfig(request, resolved.model) },
        }), request.signal, request.onProviderError);
        addUsage(continuation);
        const continuationCandidate = continuation.candidates?.[0];
        const continuationContent = continuationCandidate?.content;
        const continuationText = (continuation.text || continuationContent?.parts?.filter(part => typeof part.text === 'string').map(part => part.text || '').join('') || '').trim();
        if (continuationText) continuationParts.push(continuationText);
        if (continuationContent) contents.push(continuationContent);
        executionState.conversation = contents;
        await persistCheckpoint('response_continuation_received');
        continuationFinishReason = continuationCandidate?.finishReason;
      }
      finalText = continuationParts.join('\n\n').trim();
      if (continuationFinishReason === 'MAX_TOKENS') {
        if (request.failOnMaxTokens) throw new ModelProviderError('Response exceeded token limit—try breaking the build into sections. Completed tool results remain recorded; the response was not marked complete.', 502);
        finalText += '\n\nI have reached the response-length boundary. The work and results recorded so far are preserved; the remaining response has not been marked complete.';
      }
      break;
    }
    if (!calls.length) {
      const requiredTool = nextRequiredToolName();
      if (requiredTool && requiredToolRetryCount < 1) {
        requiredToolRetryCount += 1;
        contents.push({ role: 'user', parts: [{ text: `The required operation ${requiredTool} has not run yet. Call that exact registered function now with valid arguments. Do not answer or claim completion before the required tool returns.` }] });
        await persistCheckpoint('required_tool_call_retry');
        continue;
      }
      finalText = text;
      break;
    }
    requiredToolRetryCount = 0;

    // Persist the provider's function-call turn before starting any external operation.
    if (rawModelContent) contents.push(rawModelContent);
    executionState.conversation = contents;
    executionState.pendingToolCalls = calls.map(call => ({
      name: call.name || '',
      args: toolArguments(call.args) || {},
      ...(call.id ? { id: call.id } : {}),
      retrySafe: isParallelSafeTool(call.name || ''),
      status: 'pending' as const,
    }));
    executionState.pendingResultParts = [];
    await persistCheckpoint('tool_calls_received');
    await recoverPendingToolCalls();
  }

  const missingRequiredTool = requiredToolNames.find(name => !executionState.toolResults.some(result => result.tool_name === name && result.success));
  if (missingRequiredTool) {
    throw new ModelProviderError(`The required project step ${missingRequiredTool} was not completed successfully.`, 422);
  }

  // If the final permitted tool turn produced no user-facing answer, ask for
  // one text-only synthesis from the already-recorded tool results. This call
  // cannot re-run side effects because no function declarations are supplied.
  if (!finalText && !request.skipToolResultSynthesis && (callsMade > 0 || executionState.toolResults.length > 0)) {
    if (!consumeProviderCall(executionState, 24)) throw new ModelProviderError('Bram preserved the completed tool results but reached its provider-continuation limit before writing the final answer.', 503);
    const response = await withProviderError('google', resolved.model, () => client.models.generateContent({
      model: resolved.model,
      contents,
      config: {
        maxOutputTokens,
        ...getGeminiSamplingConfig(resolved.model, 0.2),
        ...(request.signal ? { abortSignal: request.signal } : {}),
        ...systemConfig,
          ...getGeminiThinkingConfig(request, resolved.model),
      },
    }), request.signal, request.onProviderError);
    addUsage(response);
    finalText = (response.text || response.candidates?.[0]?.content?.parts?.filter(part => typeof part.text === 'string').map(part => part.text || '').join('') || '').trim();
  }

  if (!finalText && !request.skipToolResultSynthesis) {
    throw new ModelProviderError(callsMade
      ? `Gemini executed ${callsMade} tool call(s), but could not produce a final answer${toolErrors ? `; ${toolErrors} tool result(s) reported errors` : ''}. The tool results were not re-executed. Retry with a shorter request or inspect the affected tool status before retrying any action.`
      : 'Gemini returned an empty response. Retry once; if it repeats, shorten the request or check provider availability.', 502);
  }
  return {
    text: finalText,
    model: resolved.model,
    provider: 'google',
    usage: executionState.usageReported ? normalizeUsage(executionState.inputTokens, executionState.outputTokens, cachedContentTokens) : null,
    toolCalls: executionState.toolResults.map(result => ({ name: result.tool_name, success: result.success })),
  };
}


/** Streams genuine Gemini output chunks. Once any chunk is emitted, failures are
 * surfaced to the caller rather than retried, avoiding duplicated partial text. */
async function generateTextStreamUnchecked(
  request: TextGenerationRequest,
  onText: (chunk: string) => void,
): Promise<TextGenerationResult> {
  const resolved = resolveModel(request.model);
  if (resolved.provider === 'xai') {
    const result = await generateGroqText(request, resolved.model, 'xai');
    if (result.text) onText(result.text);
    return result;
  }
  if (resolved.provider === 'groq') {
    if (request.images?.length) throw new ModelProviderError('The selected Groq fallback does not support image attachments. Retry with a text-only request.', 400);
    if (request.webSearch) throw new ModelProviderError('Live web search is not available on the Groq fallback route.', 400);
    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (!apiKey) throw new ModelProviderError('Groq fallback is not configured. Set GROQ_API_KEY on the server.', 503);
    const messages = groqMessages(request.messages);
    const maxOutputTokens = Math.max(64, Math.min(20_000, Math.trunc(request.maxOutputTokens || 3072)));
    const temperature = Math.max(0, Math.min(2, request.temperature ?? 0.3));
    try {
      const streamed = await retryStreamBeforeFirstChunk(async emit => {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          signal: request.signal,
          body: JSON.stringify({
            model: resolved.model,
            messages,
            max_completion_tokens: maxOutputTokens,
            temperature,
            stream: true,
            stream_options: { include_usage: true },
            ...(request.reasoning && resolved.model.startsWith('openai/gpt-oss-') ? { reasoning_effort: request.reasoning.effort } : {}),
          }),
        });
        if (!response.ok) {
          throw new ModelProviderError(`Groq model ${resolved.model} request failed (HTTP ${response.status}).`, response.status);
        }
        if (!response.body) throw new ModelProviderError('Groq returned an empty streaming response.', 502);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let usage: { inputTokens: number; outputTokens: number; totalTokens: number } | null = null;
        let finished = false;
        const consumeLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) return;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') { if (payload === '[DONE]') finished = true; return; }
          let chunk: { choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
          try { chunk = JSON.parse(payload); } catch { return; }
          const delta = chunk.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta) {
            fullText += delta;
            emit(delta);
          }
          if (chunk.usage) usage = normalizeUsage(chunk.usage.prompt_tokens, chunk.usage.completion_tokens);
        };
        try {
          while (!finished) {
            if (request.signal?.aborted) throw request.signal.reason ?? new Error('Request aborted');
            const { value, done } = await reader.read();
            buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
            let newline = buffer.indexOf('\n');
            while (newline >= 0) {
              consumeLine(buffer.slice(0, newline).replace(/\r$/, ''));
              buffer = buffer.slice(newline + 1);
              newline = buffer.indexOf('\n');
            }
            if (done) break;
          }
          if (buffer.trim()) consumeLine(buffer);
          if (!finished) throw new ModelProviderError('Groq streaming response ended before its completion marker.', 502);
        } finally {
          reader.releaseLock();
        }
        if (!fullText.trim()) throw new ModelProviderError('Groq returned an empty response.', 502);
        return { text: fullText, usage };
      }, onText, { signal: request.signal, maxAttempts: 2, baseDelayMs: 400, maxDelayMs: 1_800 });
      recordModelHealth(resolved.model, true);
      return { text: streamed.text, model: resolved.model, provider: 'groq', usage: streamed.usage, toolCalls: [] };
    } catch (error) {
      const candidate = error && typeof error === 'object' ? error as { status?: unknown; statusCode?: unknown } : {};
      const status = error instanceof ModelProviderError ? error.statusCode
        : typeof candidate.status === 'number' ? candidate.status
          : typeof candidate.statusCode === 'number' ? candidate.statusCode : request.signal?.aborted ? 504 : 502;
      const safeStatus = status >= 400 && status <= 599 ? status : 502;
      recordModelHealth(resolved.model, false, safeStatus);
      if (request.signal?.aborted) throw request.signal.reason ?? error;
      if (error instanceof ModelProviderError) throw error;
      throw new ModelProviderError(`Groq model ${resolved.model} could not complete the streamed response (HTTP ${safeStatus}).`, safeStatus);
    }
  }
  if (resolved.provider !== 'google') throw new ModelProviderError('Only Gemini model execution is enabled. Configure GEMINI_API_KEY.', 503);
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY on the server.', 503);
  const client = getGeminiClient(apiKey, 60_000);
  const system = request.messages.filter(message => message.role === 'system' || message.role === 'developer').map(message => message.content).join('\n\n');
  const systemConfig = await getGeminiSystemInstructionConfig(resolved.model, system);
  const maxOutputTokens = Math.max(64, Math.min(20_000, Math.trunc(request.maxOutputTokens || 3072)));
  const temperature = Math.max(0, Math.min(2, request.temperature ?? 0.3));
  let emittedText = '';
  try {
    const streamed = await retryStreamBeforeFirstChunk(async emit => {
      const stream = await client.models.generateContentStream({
        model: resolved.model,
        contents: providerContents(request.messages, request.images),
        config: { maxOutputTokens, ...getGeminiSamplingConfig(resolved.model, temperature), ...(request.signal ? { abortSignal: request.signal } : {}), ...systemConfig, ...getGeminiThinkingConfig(request, resolved.model) },
      });
      let fullText = '';
      let inputTokens: number | undefined;
      let outputTokens: number | undefined;
      let cachedContentTokens: number | undefined;
      let finishReason: string | undefined;
      for await (const chunk of stream) {
        if (request.signal?.aborted) throw request.signal.reason ?? new Error('Request aborted');
        const text = chunk.text || '';
        if (text) { fullText += text; emittedText += text; emit(text); }
        const reason = chunk.candidates?.[0]?.finishReason;
        if (reason) finishReason = String(reason);
        if (chunk.usageMetadata?.promptTokenCount !== undefined) inputTokens = chunk.usageMetadata.promptTokenCount;
        if (chunk.usageMetadata?.candidatesTokenCount !== undefined) outputTokens = chunk.usageMetadata.candidatesTokenCount;
        if (chunk.usageMetadata?.cachedContentTokenCount !== undefined) cachedContentTokens = chunk.usageMetadata.cachedContentTokenCount;
      }
      if (finishReason === 'MAX_TOKENS') throw new ModelProviderError('The response needs a continuation.', 502);
      return { text: fullText, usage: normalizeUsage(inputTokens, outputTokens, cachedContentTokens) };
    }, onText, { signal: request.signal, maxAttempts: 2, baseDelayMs: 400, maxDelayMs: 1_800 });
    recordModelHealth(resolved.model, true);
    return { text: streamed.text, model: resolved.model, provider: 'google', usage: streamed.usage, toolCalls: [] };
  } catch (error) {
    if (request.signal?.aborted) throw request.signal.reason ?? error;
    const candidate = error && typeof error === 'object' ? error as { status?: unknown; statusCode?: unknown } : {};
    const status = error instanceof ModelProviderError ? error.statusCode
      : typeof candidate.status === 'number' ? candidate.status
        : typeof candidate.statusCode === 'number' ? candidate.statusCode : 502;
    const safeStatus = status >= 400 && status <= 599 ? status : 502;
    recordModelHealth(resolved.model, false, safeStatus);
    try {
      const retryMessages = emittedText.trim()
        ? [...request.messages, { role: 'assistant' as const, content: emittedText }, { role: 'user' as const, content: 'Continue the response from exactly where it stopped. Do not repeat earlier content.' }]
        : request.messages;
      const retry = await generateText({ ...request, messages: retryMessages, maxOutputTokens });
      if (retry.text) onText(retry.text);
      recordModelHealth(resolved.model, true);
      return { ...retry, text: retry.text };
    } catch {
      if (error instanceof ModelProviderError) throw error;
      throw new ModelProviderError('The response could not be completed after an automatic retry.', safeStatus);
    }
  }
}

async function generateTextUnchecked(request: TextGenerationRequest): Promise<TextGenerationResult> {
  const resolved = resolveModel(request.model);
  if (resolved.provider === 'groq' || resolved.provider === 'xai') return generateGroqText(request, resolved.model, resolved.provider);
  if (resolved.provider !== 'google') {
    throw new ModelProviderError('Only Gemini model execution is enabled. Configure GEMINI_API_KEY.', 503);
  }
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new ModelProviderError('Gemini is not configured. Set GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY on the server.', 503);
  const client = getGeminiClient(apiKey, 60_000);
  const system = request.messages.filter(message => message.role === 'system' || message.role === 'developer').map(message => message.content).join('\n\n');
  const systemConfig = await getGeminiSystemInstructionConfig(resolved.model, system);
  const maxOutputTokens = Math.max(64, Math.min(20_000, Math.trunc(request.maxOutputTokens || 3072)));
  const temperature = Math.max(0, Math.min(2, request.temperature ?? 0.3));
  const response = await withProviderError('google', resolved.model, () => client.models.generateContent({
    model: resolved.model,
    contents: providerContents(request.messages, request.images),
    config: {
      maxOutputTokens,
      ...getGeminiSamplingConfig(resolved.model, temperature),
      ...(request.signal ? { abortSignal: request.signal } : {}),
      ...systemConfig,
      ...getGeminiThinkingConfig(request, resolved.model),
      ...(request.webSearch ? { tools: [{ googleSearch: {} }] } : {}),
    },
  }), request.signal, request.onProviderError);
  const usage = response.usageMetadata;
  const grounded = response as typeof response & { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { title?: string; uri?: string } }> } }> };
  const sources = (grounded.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
    .map(chunk => chunk.web)
    .filter((web): web is { title?: string; uri: string } => typeof web?.uri === 'string' && /^https?:\/\//i.test(web.uri))
    .filter((web, index, all) => all.findIndex(item => item.uri === web.uri) === index)
    .slice(0, 8);
  const baseText = (response.text || '').trim();
  const sourceText = sources.length ? `\n\nSources\n${sources.map(source => `- ${source.title || source.uri}: ${source.uri}`).join('\n')}` : '';
  return {
    text: `${baseText}${sourceText}`.trim(),
    model: resolved.model,
    provider: 'google',
    usage: normalizeUsage(usage?.promptTokenCount, usage?.candidatesTokenCount, (usage as any)?.cachedContentTokenCount),
    toolCalls: [],
    ...(sources.length ? { sources: sources.map(source => ({ title: source.title, uri: source.uri })) } : {}),
  };
}

async function executeWithPlatformSpend<T extends TextGenerationResult>(
  request: TextGenerationRequest,
  execute: (reservedRequest: TextGenerationRequest) => Promise<T>,
  turns = 1,
): Promise<T> {
  if (request.spendReservationId) return execute(request);
  const resolved = resolveModel(request.model);
  if (process.env.NODE_ENV === 'test' || process.env.NODE_TEST_CONTEXT || process.argv.includes('--test') || !isProviderConfigured(resolved.provider)) return execute(request);
  const spendControls = await import('./platform-spend-controls.ts');
  try {
    return await spendControls.withPlatformSpendControl({
      provider: resolved.provider,
      model: resolved.model,
      feature: 'braverton_ai',
      messages: request.messages,
      maxOutputTokens: request.maxOutputTokens,
      turns,
      imageCount: request.images?.length || 0,
    }, (reservationId) => execute({ ...request, spendReservationId: reservationId }));
  } catch (error) {
    if (error instanceof spendControls.PlatformSpendLimitError) {
      throw new ModelProviderError(error.message, error.statusCode);
    }
    throw error;
  }
}

export async function generateTextWithTools(
  request: TextGenerationRequest & { tools: AssistantTool[]; executeTool: AssistantToolExecutor; maxToolCalls?: number; requiredToolName?: string; requiredToolSequence?: string[] },
): Promise<TextGenerationResult> {
  return executeWithPlatformSpend(request, reserved => generateTextWithToolsUnchecked(reserved as typeof request), Math.max(1, Math.min(12, Math.trunc(request.maxToolTurns || 12))));
}

export async function generateTextStream(
  request: TextGenerationRequest,
  onText: (chunk: string) => void,
): Promise<TextGenerationResult> {
  return executeWithPlatformSpend(request, reserved => generateTextStreamUnchecked(reserved, onText));
}

export async function generateText(request: TextGenerationRequest): Promise<TextGenerationResult> {
  return executeWithPlatformSpend(request, reserved => generateTextUnchecked(reserved));
}
