import { adminSupabase } from '@/lib/auth';
import { assertBramExecutionTransition, type BramExecutionStatus } from './execution-state-machine';

export { assertBramExecutionTransition, canTransitionBramExecution } from './execution-state-machine';
export type { BramExecutionStatus } from './execution-state-machine';

const SENSITIVE_KEY = /(token|secret|password|password_key|api[_-]?key|authorization|cookie|credential|private[_-]?key|service[_-]?role)/i;

export function redactBramArguments(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, 100).map(item => redactBramArguments(item, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, nested]) => [
      key,
      SENSITIVE_KEY.test(key) ? '[REDACTED]' : redactBramArguments(nested, depth + 1),
    ]));
  }
  if (typeof value === 'string') return value.length > 4000 ? value.slice(0, 4000) + '...[truncated]' : value;
  return value;
}

export async function startBramExecution(input: {
  executionId: string;
  userId: string;
  sessionId: string;
  requestId: string;
  projectId?: string | null;
  operation: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await adminSupabase().from('bram_executions').upsert({
    execution_id: input.executionId,
    user_id: input.userId,
    session_id: input.sessionId,
    request_id: input.requestId,
    project_id: input.projectId || null,
    operation: input.operation.slice(0, 100),
    status: 'RECEIVED',
    metadata: input.metadata || {},
  }, { onConflict: 'execution_id' });
}

export async function transitionBramExecution(input: {
  executionId: string;
  userId: string;
  to: BramExecutionStatus;
  errorCode?: string;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const db = adminSupabase();
  const { data } = await db.from('bram_executions').select('status,metadata').eq('execution_id', input.executionId).eq('user_id', input.userId).maybeSingle();
  const from = (data?.status as BramExecutionStatus) || 'RECEIVED';
  assertBramExecutionTransition(from, input.to);
  await db.from('bram_executions').update({
    status: input.to,
    metadata: { ...(data?.metadata && typeof data.metadata === 'object' ? data.metadata as Record<string, unknown> : {}), ...(input.metadata || {}) },
    error_code: input.errorCode || null,
    error_message: input.errorMessage ? input.errorMessage.slice(0, 2000) : null,
    completed_at: input.to === 'COMPLETED' || input.to === 'FAILED' ? new Date().toISOString() : null,
  }).eq('execution_id', input.executionId).eq('user_id', input.userId);
}

export async function recordBramToolInvocation(input: {
  executionId: string;
  userId: string;
  sessionId: string;
  requestId: string;
  projectId?: string | null;
  toolName: string;
  arguments: unknown;
  responseSummary: string;
  succeeded: boolean;
  errorCode?: string;
  retryCount?: number;
}): Promise<void> {
  await adminSupabase().from('bram_tool_invocations').insert({
    execution_id: input.executionId,
    user_id: input.userId,
    session_id: input.sessionId,
    request_id: input.requestId,
    project_id: input.projectId || null,
    tool_name: input.toolName.slice(0, 120),
    arguments_redacted: redactBramArguments(input.arguments),
    response_summary: input.responseSummary.slice(0, 12_000),
    verification_status: input.succeeded ? 'verified' : 'failed',
    succeeded: input.succeeded,
    error_code: input.errorCode?.slice(0, 100) || null,
    retry_count: Math.max(0, Math.min(10, input.retryCount || 0)),
    completed_at: new Date().toISOString(),
  });
}
