import { adminSupabase } from '@/lib/auth';

export const MAX_BRAM_CHECKPOINT_BYTES = 512 * 1024;

export type BramExecutionCheckpoint = {
  id: string;
  user_id: string;
  session_id: string;
  request_id: string;
  execution_id: string;
  checkpoint_key: string;
  checkpoint: Record<string, unknown>;
  status: 'resumable' | 'consumed' | 'failed';
  created_at: string;
  updated_at: string;
  consumed_at: string | null;
};

export function validateBramCheckpoint(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  try {
    const encoded = JSON.stringify(value);
    return typeof encoded === 'string' && Buffer.byteLength(encoded, 'utf8') <= MAX_BRAM_CHECKPOINT_BYTES;
  } catch {
    return false;
  }
}

/** Persist a bounded checkpoint through a service-role-only, idempotent database function. */
export async function saveBramExecutionCheckpoint(input: {
  userId: string;
  sessionId: string;
  requestId: string;
  executionId: string;
  checkpointKey: string;
  checkpoint: Record<string, unknown>;
}): Promise<string> {
  if (![input.userId, input.sessionId, input.executionId].every(value => /^[0-9a-f-]{36}$/i.test(value)) ||
      !input.requestId || input.requestId.length > 128 ||
      !/^[A-Za-z0-9._:-]{1,120}$/.test(input.checkpointKey) ||
      !validateBramCheckpoint(input.checkpoint)) {
    throw new Error('Invalid or oversized Bram execution checkpoint.');
  }
  const { data, error } = await adminSupabase().rpc('save_bram_execution_checkpoint', {
    p_user_id: input.userId,
    p_session_id: input.sessionId,
    p_request_id: input.requestId,
    p_execution_id: input.executionId,
    p_checkpoint_key: input.checkpointKey,
    p_checkpoint: input.checkpoint,
  });
  if (error || typeof data !== 'string') throw new Error('Bram execution checkpoint could not be persisted.');
  return data;
}

/** Load only the caller's resumable checkpoint; callers must independently authorize the chat session. */
export async function loadBramExecutionCheckpoint(input: {
  userId: string;
  sessionId: string;
  requestId: string;
  checkpointKey: string;
}): Promise<BramExecutionCheckpoint | null> {
  if (![input.userId, input.sessionId].every(value => /^[0-9a-f-]{36}$/i.test(value)) ||
      !input.requestId || input.requestId.length > 128 ||
      !/^[A-Za-z0-9._:-]{1,120}$/.test(input.checkpointKey)) {
    throw new Error('Invalid Bram checkpoint lookup.');
  }
  const { data, error } = await adminSupabase().from('bram_execution_checkpoints')
    .select('id,user_id,session_id,request_id,execution_id,checkpoint_key,checkpoint,status,created_at,updated_at,consumed_at')
    .eq('user_id', input.userId).eq('session_id', input.sessionId)
    .eq('request_id', input.requestId).eq('checkpoint_key', input.checkpointKey)
    .eq('status', 'resumable').maybeSingle();
  if (error) throw new Error('Bram execution checkpoint could not be loaded.');
  return data as BramExecutionCheckpoint | null;
}

/** Atomic single-use transition prevents two workers from replaying one checkpoint concurrently. */
export async function consumeBramExecutionCheckpoint(checkpointId: string, userId: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(checkpointId) || !/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new Error('Invalid Bram checkpoint identity.');
  }
  const { data, error } = await adminSupabase().rpc('consume_bram_execution_checkpoint', {
    p_checkpoint_id: checkpointId,
    p_user_id: userId,
  });
  if (error) throw new Error('Bram execution checkpoint could not be consumed.');
  return data === true;
}
