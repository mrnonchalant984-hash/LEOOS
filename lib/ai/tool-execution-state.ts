export type ToolExecutionResult = { text: string; isError?: boolean };

export type RecordedToolResult = {
  tool_name: string;
  success: boolean;
  result: string;
};

export type PendingToolCall = { name: string; args: Record<string, unknown>; id?: string; retrySafe: boolean; status: 'pending' | 'running' };

export type ToolExecutionState = {
  requestId: string;
  /** Gemini conversation, including every function call and its matching response. */
  conversation?: unknown[];
  /** Per-request operation cache. A state-changing operation is never replayed during fallback. */
  operations: Map<string, { promise: Promise<ToolExecutionResult>; attempts: number; retrySafe: boolean }>;
  /** Bounded partial results returned to the client if final synthesis fails. */
  toolResults: RecordedToolResult[];
  /** Calls persisted before execution; running non-read operations are ambiguous after interruption. */
  pendingToolCalls: PendingToolCall[];
  /** Function responses accumulated for the current Gemini tool-call turn. */
  pendingResultParts: unknown[];
  providerCalls: number;
  toolCallCount: number;
  inputTokens: number;
  outputTokens: number;
  usageReported: boolean;
};

export function createToolExecutionState(requestId: string): ToolExecutionState {
  return { requestId, operations: new Map(), toolResults: [], pendingToolCalls: [], pendingResultParts: [], providerCalls: 0, toolCallCount: 0, inputTokens: 0, outputTokens: 0, usageReported: false };
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value as Record<string, unknown>).sort().map(key => [
      key,
      stableValue((value as Record<string, unknown>)[key]),
    ]));
  }
  return value;
}

export function operationKey(name: string, args: Record<string, unknown>) {
  return JSON.stringify([name, stableValue(args)]);
}

/**
 * Execute a tool at most once for this chat request. This is deliberately
 * conservative: even failed operations are not replayed automatically because
 * a timeout/error may have occurred after an external side effect committed.
 */
export async function executeToolOnce(
  state: ToolExecutionState,
  name: string,
  args: Record<string, unknown>,
  execute: () => Promise<ToolExecutionResult>,
  maxExecutions = 24,
  retrySafe = false,
): Promise<ToolExecutionResult> {
  const key = operationKey(name, args);
  const existing = state.operations.get(key);
  if (existing) {
    let previous: ToolExecutionResult;
    try { previous = await existing.promise; }
    catch { previous = { text: 'The previous tool attempt failed before returning a result.', isError: true }; }
    if (!previous.isError || !existing.retrySafe || !retrySafe || existing.attempts >= 2) return previous;
    const retryPromise = execute();
    state.operations.set(key, { promise: retryPromise, attempts: existing.attempts + 1, retrySafe: true });
    const retried = await retryPromise;
    state.toolResults.push({ tool_name: name, success: !retried.isError, result: retried.text.slice(0, 12_000) });
    return retried;
  }
  if (state.toolCallCount >= maxExecutions) {
    const limited = { text: 'Bram reached the per-request tool execution limit. No additional operation was started.', isError: true };
    state.toolResults.push({ tool_name: name, success: false, result: limited.text });
    return limited;
  }
  state.toolCallCount += 1;

  const operation = execute();
  state.operations.set(key, { promise: operation, attempts: 1, retrySafe });
  const result = await operation;
  state.toolResults.push({
    tool_name: name,
    success: !result.isError,
    result: result.text.slice(0, 12_000),
  });
  return result;
}

export function consumeProviderCall(state: ToolExecutionState, maxCalls = 24) {
  if (state.providerCalls >= maxCalls) return false;
  state.providerCalls += 1;
  return true;
}


export function restoreToolExecutionState(state: ToolExecutionState, snapshot: Record<string, unknown>) {
  if (snapshot.version !== 1 || !Array.isArray(snapshot.conversation) || !Array.isArray(snapshot.toolResults)) return false;
  if (snapshot.toolResults.some(item => !item || typeof item !== 'object' || typeof (item as Record<string, unknown>).tool_name !== 'string' || typeof (item as Record<string, unknown>).success !== 'boolean' || typeof (item as Record<string, unknown>).result !== 'string')) return false;
  if (snapshot.pendingToolCalls !== undefined && (!Array.isArray(snapshot.pendingToolCalls) || snapshot.pendingToolCalls.some(item => !item || typeof item !== 'object' || typeof (item as Record<string, unknown>).name !== 'string' || !['pending', 'running'].includes(String((item as Record<string, unknown>).status))))) return false;
  if (snapshot.pendingResultParts !== undefined && !Array.isArray(snapshot.pendingResultParts)) return false;
  state.conversation = snapshot.conversation;
  state.toolResults = (snapshot.toolResults as RecordedToolResult[]).slice(0, 40);
  state.pendingToolCalls = (Array.isArray(snapshot.pendingToolCalls) ? snapshot.pendingToolCalls : []) as PendingToolCall[];
  state.pendingResultParts = Array.isArray(snapshot.pendingResultParts) ? snapshot.pendingResultParts : [];
  state.providerCalls = Number.isInteger(snapshot.providerCalls) ? Math.max(0, Math.min(24, Number(snapshot.providerCalls))) : 0;
  state.toolCallCount = Number.isInteger(snapshot.toolCallCount) ? Math.max(0, Math.min(24, Number(snapshot.toolCallCount))) : 0;
  return true;
}
