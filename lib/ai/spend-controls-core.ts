export type SpendUsage = { inputTokens?: number | null; outputTokens?: number | null } | null;

export function estimateInputTokens(messages: Array<{ content?: string }>, imageCount = 0) {
  const characters = messages.reduce((total, message) => total + (typeof message.content === 'string' ? message.content.length : 0), 0);
  return Math.max(1, Math.ceil(characters / 4) + messages.length * 8 + Math.max(0, Math.min(8, Math.trunc(imageCount))) * 1024);
}

export function estimateOutputTokens(maxOutputTokens: number | undefined, turns = 1) {
  const perTurn = Math.max(64, Math.min(20_000, Math.trunc(maxOutputTokens || 1200)));
  const boundedTurns = Math.max(1, Math.min(5, Math.trunc(turns || 1)));
  return Math.min(100_000, perTurn * boundedTurns);
}
