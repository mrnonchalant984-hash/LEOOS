/**
 * Only independent read-only calls may share a provider tool-call turn.
 * Mutating, approval-gated, deployment, and execution tools remain serialized.
 */
export const MAX_PARALLEL_READ_TOOLS = 3;

export function isParallelSafeTool(name: string): boolean {
  return name === 'web_research' ||
    /^(?:fetch_public_url|bram_computer_use_(?:history|status))$/.test(name) ||
    /^(?:get|list|read|search|inspect|fetch|check|lookup|find|view|load|query|compare)(?:_|$)/i.test(name);
}

export function createToolExecutionBatches<T extends { name: string }>(
  calls: T[],
  maxConcurrency = MAX_PARALLEL_READ_TOOLS,
): T[][] {
  const limit = Math.max(1, Math.min(MAX_PARALLEL_READ_TOOLS, Math.trunc(maxConcurrency) || 1));
  const batches: T[][] = [];
  let index = 0;
  while (index < calls.length) {
    const call = calls[index];
    if (!isParallelSafeTool(call.name)) {
      batches.push([call]);
      index += 1;
      continue;
    }
    const batch: T[] = [];
    while (index < calls.length && batch.length < limit && isParallelSafeTool(calls[index].name)) {
      batch.push(calls[index]);
      index += 1;
    }
    batches.push(batch);
  }
  return batches;
}
