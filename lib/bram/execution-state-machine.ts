export type BramExecutionStatus = 'RECEIVED' | 'PLANNING' | 'EXECUTING' | 'VERIFYING' | 'COMPLETED' | 'FAILED' | 'RECOVERING';

const ALLOWED_TRANSITIONS: Record<BramExecutionStatus, BramExecutionStatus[]> = {
  RECEIVED: ['PLANNING', 'FAILED'],
  PLANNING: ['EXECUTING', 'FAILED'],
  EXECUTING: ['VERIFYING', 'FAILED'],
  VERIFYING: ['COMPLETED', 'FAILED'],
  FAILED: ['RECOVERING', 'EXECUTING'],
  RECOVERING: ['EXECUTING', 'FAILED'],
  COMPLETED: [],
};

export function canTransitionBramExecution(from: BramExecutionStatus, to: BramExecutionStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) === true;
}

export function assertBramExecutionTransition(from: BramExecutionStatus, to: BramExecutionStatus): void {
  if (!canTransitionBramExecution(from, to)) throw new Error(`Invalid Bram execution transition: ${from} -> ${to}`);
}
