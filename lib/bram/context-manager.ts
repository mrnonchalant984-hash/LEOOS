export type BramHistoryTurn = { role: 'user' | 'assistant'; content: string };

export const MAX_BRAM_MESSAGE_CHARS = 80_000;
export const MAX_BRAM_DOCUMENT_CONTEXT_CHARS = 320_000;

export function getBramUploadContextLimitMessage() {
  return 'This request is larger than the current service limit. One or more uploaded files exceed the maximum context allowance. Remove or split the oversized uploaded files; your plain-text prompt and conversation remain preserved.';
}
export const MAX_BRAM_HISTORY_CONTEXT_CHARS = 24_000;
const RECENT_TURNS = 15;

function normalizeTurn(turn: BramHistoryTurn): BramHistoryTurn | null {
  if ((turn.role !== 'user' && turn.role !== 'assistant') || typeof turn.content !== 'string') return null;
  const content = turn.content.replace(/\u0000/g, '').trim();
  return content ? { role: turn.role, content } : null;
}

function compactOlderTurn(turn: BramHistoryTurn, maxChars: number): string {
  const content = turn.content.replace(/\r/g, '').trim();
  if (content.length <= maxChars) return content;
  const lines = content.split('\n').map(line => line.trim()).filter(Boolean);
  const important = lines.filter(line =>
    /^(?:#{1,6}\s|[-*]\s|\d+[.)]\s)|\b(?:must|must not|should|should not|required|requirement|important|never|always|do not|don't|definition of done|acceptance|goal|objective|constraint)\b/i.test(line),
  );
  const selected = [...new Set([...important, lines[0] || '', lines[lines.length - 1] || ''])];
  let summary = selected.join('\n').slice(0, maxChars);
  if (!summary) summary = content.slice(0, maxChars);
  return summary + '\n[Earlier message compacted; the full conversation remains saved.]';
}

/**
 * Keeps the current user instruction intact, carries recent turns verbatim,
 * and compresses older turns into a bounded context note. This is deterministic
 * and does not ask a model to invent or reinterpret user requirements.
 */
export function buildBramConversationContext(
  rawHistory: BramHistoryTurn[],
  currentMessage: string,
  persistedSummary = '',
  options: { model?: string } = {},
): { summary: string; recent: BramHistoryTurn[]; currentMessage: string } {
  if (typeof currentMessage !== 'string' || !currentMessage.trim()) {
    throw new TypeError('A non-empty current message is required.');
  }
  if (currentMessage.length > MAX_BRAM_MESSAGE_CHARS) {
    throw new RangeError(`This message is longer than Braverton's current ${MAX_BRAM_MESSAGE_CHARS.toLocaleString()}-character request limit. Your text has not been processed or shortened.`);
  }

  const modelId = (options.model || '').replace(/^google\//, '');
  const historyBudget = modelId.startsWith('gemini-4-') ? 48_000 : MAX_BRAM_HISTORY_CONTEXT_CHARS;
  const history = rawHistory.map(normalizeTurn).filter((turn): turn is BramHistoryTurn => Boolean(turn));
  const recent = history.slice(-RECENT_TURNS);
  const olderHistory = history.slice(0, Math.max(0, history.length - RECENT_TURNS));
  const importantUserTurns = olderHistory.map((turn, index) => ({ turn, index })).filter(({ turn }) =>
    turn.role === 'user' && /\b(must|must not|required|requirement|important|never|always|goal|objective|definition of done|acceptance|project brief|build specification)\b/i.test(turn.content),
  );
  const selectedIndices = new Set<number>([
    ...olderHistory.slice(0, 2).map((_, index) => index),
    ...importantUserTurns.slice(0, 10).map(item => item.index),
    ...importantUserTurns.slice(-10).map(item => item.index),
    ...olderHistory.slice(-8).map((_, index) => olderHistory.length - Math.min(8, olderHistory.length) + index),
  ]);
  const older = [...selectedIndices].sort((left, right) => left - right).map(index => olderHistory[index]);
  const perTurnBudget = Math.max(240, Math.floor(historyBudget / Math.max(1, older.length)));
  const summaryParts = older.map((turn, index) => {
    const label = turn.role === 'user' ? 'Earlier user requirement' : 'Earlier assistant outcome';
    return `[${index + 1}] ${label}:\n${compactOlderTurn(turn, perTurnBudget)}`;
  });
  const deterministicSummary = summaryParts.join('\n\n');
  let summary = [persistedSummary.trim(), deterministicSummary].filter(Boolean).join('\n\n');
  if (summary.length > historyBudget) {
    summary = summary.slice(-historyBudget);
  }
  return { summary, recent, currentMessage };
}


/** Bound fallback context while preserving system policy and the complete current instruction. */
export const MAX_BRAM_FALLBACK_CONTEXT_CHARS = 64_000;
export function compactBramMessagesForFallback<T extends { role: string; content: string }>(
  messages: T[],
  maxChars = MAX_BRAM_FALLBACK_CONTEXT_CHARS,
): T[] {
  const system = messages.filter(item => item.role === 'system' || item.role === 'developer');
  // System/developer instructions are sometimes appended by multiple routing layers.
  // Keep the first exact copy only; the complete current user specification is never shortened.
  const uniqueSystem = [...new Map(system.map(item => [item.content.trim(), item])).values()];
  const currentIndex = messages.map(item => item.role).lastIndexOf('user');
  if (currentIndex < 0) return messages;
  const current = messages[currentIndex];
  const mandatory = [...uniqueSystem, current];
  const mandatoryChars = mandatory.reduce((sum, item) => sum + item.content.length, 0);
  if (mandatoryChars > maxChars) throw new RangeError('The current instruction and required system context exceed the safe fallback provider limit. Split source material into separate files; keep the complete project requirements in the current instruction.');
  let remaining = maxChars - mandatoryChars;
  const history = messages.filter((item, index) => index !== currentIndex && item.role !== 'system' && item.role !== 'developer');
  const retained: T[] = [];
  for (let i = history.length - 1; i >= 0 && remaining > 0; i -= 1) {
    const item = history[i];
    if (item.content.length <= remaining) {
      retained.unshift(item);
      remaining -= item.content.length;
      continue;
    }
    const marker = '\n[Earlier context omitted for provider size; full conversation remains saved.]';
    if (remaining <= marker.length + 32) break;
    const content = item.content.slice(-(remaining - marker.length)) + marker;
    retained.unshift({ ...item, content });
    remaining -= content.length;
    break;
  }
  return [...uniqueSystem, ...retained, current];
}

/**
 * Shrink fallback tool metadata without changing tool names, required fields, or validation schemas.
 * Descriptions are advisory; the executable schema remains intact.
 */
export function compactBramToolDefinitionsForFallback<T extends { name: string; description?: string; inputSchema?: unknown }>(
  tools: T[],
  maxChars = 8_000,
): T[] {
  const seen = new Set<string>();
  const compactSchema = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(compactSchema);
    if (!value || typeof value !== 'object') return value;
    const output: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'description' || key === 'examples' || key === 'example') continue;
      output[key] = compactSchema(child);
    }
    return output;
  };
  const compacted = tools.filter(tool => {
    if (!tool?.name || seen.has(tool.name)) return false;
    seen.add(tool.name);
    return true;
  }).map(tool => ({
    ...tool,
    description: typeof tool.description === 'string' ? tool.description.slice(0, 240) : tool.description,
    ...(tool.inputSchema !== undefined ? { inputSchema: compactSchema(tool.inputSchema) } : {}),
  })) as T[];
  const size = compacted.reduce((total, tool) => total + JSON.stringify(tool).length, 0);
  if (size > Math.max(0, maxChars)) {
    throw new RangeError('Fallback tool definitions exceed the reserved provider context budget.');
  }
  return compacted;
}


/** Keep external fallback function schemas task-scoped and within a conservative budget. */
export const MAX_BRAM_FALLBACK_TOOL_DEFINITION_CHARS = 12_000;
const BUILDER_FALLBACK_TOOL_PRIORITY = [
  'save_project_files',
  'read_workspace_source_file',
  'get_project_files',
  'get_workspace_source_manifest',
] as const;

type FallbackToolDefinition = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

function compactFallbackSchema(value: unknown, requiredOnly = false, depth = 0): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 8) return { type: 'string' };
  const source = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  if (typeof source.type === 'string') output.type = source.type;
  if (typeof source.description === 'string') output.description = source.description.slice(0, 72);
  if (Array.isArray(source.enum)) output.enum = source.enum.slice(0, 12);
  if (source.nullable === true) output.nullable = true;
  const required = Array.isArray(source.required)
    ? source.required.filter((name): name is string => typeof name === 'string')
    : [];
  if (required.length) output.required = required;
  if (source.type === 'object' && source.properties && typeof source.properties === 'object' && !Array.isArray(source.properties)) {
    const entries = Object.entries(source.properties as Record<string, unknown>);
    const kept = requiredOnly ? entries.filter(([name]) => required.includes(name)) : entries.slice(0, 18);
    output.properties = Object.fromEntries(kept.map(([name, schema]) => [
      name,
      compactFallbackSchema(schema, requiredOnly, depth + 1),
    ]));
    if (!requiredOnly && source.additionalProperties === false) output.additionalProperties = false;
  }
  if (source.type === 'array' && source.items) output.items = compactFallbackSchema(source.items, requiredOnly, depth + 1);
  return output;
}

function compactFallbackTool(tool: FallbackToolDefinition, requiredOnly = false): FallbackToolDefinition {
  return {
    name: tool.name,
    description: tool.description.slice(0, requiredOnly ? 48 : 120),
    inputSchema: compactFallbackSchema(tool.inputSchema, requiredOnly),
  };
}

/**
 * Builder fallbacks must never inherit research, browser, MCP, integration, or
 * platform-admin declarations. Preserve the verified workspace write/read/list
 * tools, and degrade optional schema detail before omitting any optional tool.
 */
export function compactBramToolDefinitionsForFallback<T extends FallbackToolDefinition>(
  tools: T[],
  maxChars = MAX_BRAM_FALLBACK_TOOL_DEFINITION_CHARS,
): T[] {
  const byName = new Map(tools.map(tool => [tool.name, tool]));
  const ordered = BUILDER_FALLBACK_TOOL_PRIORITY
    .map(name => byName.get(name))
    .filter((tool): tool is T => Boolean(tool));
  const compacted: T[] = [];
  const sizeOf = (items: T[]) => items.reduce((sum, tool) =>
    sum + JSON.stringify({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema }).length, 0);
  for (const original of ordered) {
    const compact = compactFallbackTool(original) as T;
    if (sizeOf([...compacted, compact]) <= maxChars) {
      compacted.push(compact);
      continue;
    }
    const minimal = compactFallbackTool(original, true) as T;
    if (sizeOf([...compacted, minimal]) <= maxChars) compacted.push(minimal);
    // Optional read/list tools are omitted if the hard budget is still exhausted.
    // Never throw a local budget exception that masks the upstream provider error.
  }
  return compacted;
}

export function classifyBramError(statusCode: number, originalMessage = ''): { code: string; status_code: number; retryable: boolean } {
  const message = originalMessage.toLowerCase();
  if (statusCode === 401 || statusCode === 403) return { code: 'AUTH_OR_SESSION', status_code: statusCode, retryable: false };
  if (statusCode === 429) return { code: 'RATE_LIMIT_OR_QUOTA', status_code: 429, retryable: true };
  if (statusCode === 413 || (statusCode === 400 && /context|token limit|payload.{0,30}(?:large|exceeds)|too many tokens/.test(message))) return { code: 'CONTEXT_LIMIT', status_code: 413, retryable: false };
  if (statusCode === 408 || statusCode === 504 || /timed out|deadline exceeded/.test(message)) return { code: 'TIMEOUT', status_code: statusCode || 504, retryable: true };
  if (statusCode === 422 || (statusCode === 400 && /tool|schema|argument|validation/.test(message))) return { code: 'TOOL_VALIDATION_FAILED', status_code: statusCode || 422, retryable: false };
  if (/stream.*(?:interrupted|ended|closed)|premature.*stream/.test(message)) return { code: 'STREAM_INTERRUPTED', status_code: statusCode || 502, retryable: true };
  if (statusCode === 0) return { code: 'NETWORK_FAILURE', status_code: 0, retryable: true };
  if ([500, 502, 503].includes(statusCode)) return { code: 'PROVIDER_UNAVAILABLE', status_code: statusCode, retryable: true };
  return { code: 'REQUEST_FAILED', status_code: statusCode || 400, retryable: statusCode >= 500 };
}

export function getBramProviderErrorMessage(statusCode: number, originalMessage = ''): string {
  if (statusCode === 429) return 'Bram is temporarily receiving too many requests from the AI provider. Your instruction has not been deliberately shortened. Please wait briefly and continue in this conversation; saved project changes remain subject to Bram’s file-save verification.';
  if (statusCode === 502 || statusCode === 503 || statusCode === 504) return 'Bram’s AI provider is temporarily unavailable or took too long to respond. The request may be resumable from its saved execution checkpoint. No build is marked complete unless the workspace files are verified.';
  if (statusCode === 422) return 'Bram could not complete a required project step. The build remains incomplete; saved work is not treated as complete unless the workspace confirms it.';
  if ((statusCode === 400 || statusCode === 413) && /context(?: window| length| size)|input token count|token limit exceeded|maximum context|prompt is too long|too many tokens|request payload.{0,30}(?:too large|exceeds)/i.test(originalMessage)) return 'The AI provider rejected the amount of context in this request. Bram preserved the conversation and will not claim the work was completed.';
  if (statusCode === 400) return 'The AI provider rejected the request parameters or tool schema. The conversation is preserved; correct the provider request configuration before retrying.';
  if (statusCode === 413) return 'The AI provider rejected the request payload as too large. Your prompt was preserved; split the request into smaller steps.';
  return 'Bram could not complete this request. The conversation remains available; any project changes must be verified before they are treated as saved.';
}
