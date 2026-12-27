import { adminSupabase } from '@/lib/auth';
import { MAX_BRAM_CHECKPOINT_BYTES, validateBramCheckpoint } from '@/lib/bram/checkpoint-validation';

export { MAX_BRAM_CHECKPOINT_BYTES, validateBramCheckpoint };

export class BramCheckpointCompletedError extends Error {
  readonly status = 409;
  readonly code = 'BRAM_REQUEST_ALREADY_COMPLETED';
  constructor() {
    super('This chat request has already completed. Refresh the conversation instead of replaying it.');
    this.name = 'BramCheckpointCompletedError';
  }
}

export class BramCheckpointBusyError extends Error {
  readonly status = 409;
  readonly code = 'BRAM_REQUEST_IN_PROGRESS';
  constructor() {
    super('This chat request is already being processed by another worker.');
    this.name = 'BramCheckpointBusyError';
  }
}

export type BramExecutionCheckpoint = {
  id: string; user_id: string; session_id: string; request_id: string; execution_id: string;
  checkpoint_key: string; checkpoint: Record<string, unknown>;
  status: 'resumable' | 'consumed' | 'failed'; created_at: string; updated_at: string; consumed_at: string | null;
};

export async function saveBramExecutionCheckpoint(input: {
  userId: string; sessionId: string; requestId: string; executionId: string;
  checkpointKey: string; checkpoint: Record<string, unknown>;
}): Promise<string> {
  if (![input.userId, input.sessionId, input.executionId].every(value => /^[0-9a-f-]{36}$/i.test(value)) ||
      !input.requestId || input.requestId.length > 128 ||
      !/^[A-Za-z0-9._:-]{1,120}$/.test(input.checkpointKey) ||
      !validateBramCheckpoint(input.checkpoint)) throw new Error('Invalid or oversized Bram execution checkpoint.');
  const { data, error } = await adminSupabase().rpc('save_bram_execution_checkpoint', {
    p_user_id: input.userId, p_session_id: input.sessionId, p_request_id: input.requestId,
    p_execution_id: input.executionId, p_checkpoint_key: input.checkpointKey, p_checkpoint: input.checkpoint,
  });
  if (error) {
    console.error(JSON.stringify({ event: 'bram.execution.checkpoint_save_failed', request_id: input.requestId, execution_id: input.executionId, error_code: error.code || null, error_message: String(error.message || 'unknown').slice(0, 500), error_details: String(error.details || '').slice(0, 500), error_hint: String(error.hint || '').slice(0, 300) }));
    throw new Error(`Bram execution checkpoint database write failed (${error.code || 'unknown'}): ${String(error.message || 'unknown').slice(0, 300)}`);
  }
  if (typeof data !== 'string') {
    const { data: existing } = await adminSupabase().from('bram_execution_checkpoints')
      .select('status').eq('user_id', input.userId).eq('request_id', input.requestId)
      .eq('checkpoint_key', input.checkpointKey).maybeSingle();
    if (existing?.status === 'consumed') {
      console.info(JSON.stringify({ event: 'bram.execution.checkpoint_already_consumed', request_id: input.requestId }));
      throw new BramCheckpointCompletedError();
    }
    console.warn(JSON.stringify({ event: 'bram.execution.checkpoint_lease_conflict', request_id: input.requestId, execution_id: input.executionId }));
    throw new BramCheckpointBusyError();
  }
  return data;
}

/** Caller must verify chat ownership before loading a checkpoint. */
export async function loadBramExecutionCheckpoint(input: {
  userId: string; sessionId: string; requestId: string; checkpointKey: string;
}): Promise<BramExecutionCheckpoint | null> {
  if (![input.userId, input.sessionId].every(value => /^[0-9a-f-]{36}$/i.test(value)) ||
      !input.requestId || input.requestId.length > 128 ||
      !/^[A-Za-z0-9._:-]{1,120}$/.test(input.checkpointKey)) throw new Error('Invalid Bram checkpoint lookup.');
  const { data, error } = await adminSupabase().from('bram_execution_checkpoints')
    .select('id,user_id,session_id,request_id,execution_id,checkpoint_key,checkpoint,status,created_at,updated_at,consumed_at')
    .eq('user_id', input.userId).eq('session_id', input.sessionId)
    .eq('request_id', input.requestId).eq('checkpoint_key', input.checkpointKey)
    .eq('status', 'resumable').maybeSingle();
  if (error) throw new Error('Bram execution checkpoint could not be loaded.');
  return data as BramExecutionCheckpoint | null;
}

export async function consumeBramExecutionCheckpoint(checkpointId: string, userId: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(checkpointId) || !/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('Invalid Bram checkpoint identity.');
  const { data, error } = await adminSupabase().rpc('consume_bram_execution_checkpoint', {
    p_checkpoint_id: checkpointId, p_user_id: userId,
  });
  if (error) throw new Error('Bram execution checkpoint could not be consumed.');
  return data === true;
}


/** Atomically acquire the resume lease. A false result means another worker owns it. */
export async function claimBramExecutionCheckpoint(input: {
  userId: string; sessionId: string; requestId: string; executionId: string;
}): Promise<boolean> {
  if (![input.userId, input.sessionId, input.executionId].every(value => /^[0-9a-f-]{36}$/i.test(value)) ||
      !input.requestId || input.requestId.length > 128) throw new Error('Invalid Bram checkpoint lease identity.');
  const { data, error } = await adminSupabase().rpc('claim_bram_execution_checkpoint', {
    p_user_id: input.userId, p_session_id: input.sessionId, p_request_id: input.requestId,
    p_lease_token: input.executionId,
  });
  if (error) throw new Error('Bram execution checkpoint lease could not be acquired.');
  return data === true;
}

/** Release a lease after completion or interruption; completed checkpoints become one-shot. */
export async function releaseBramExecutionCheckpoint(input: {
  checkpointId: string; userId: string; executionId: string; consume: boolean;
}): Promise<boolean> {
  if (![input.checkpointId, input.userId, input.executionId].every(value => /^[0-9a-f-]{36}$/i.test(value))) {
    throw new Error('Invalid Bram checkpoint release identity.');
  }
  const { data, error } = await adminSupabase().rpc('release_bram_execution_checkpoint', {
    p_checkpoint_id: input.checkpointId, p_user_id: input.userId,
    p_lease_token: input.executionId, p_consume: input.consume,
  });
  if (error) throw new Error('Bram execution checkpoint lease could not be released.');
  return data === true;
}
