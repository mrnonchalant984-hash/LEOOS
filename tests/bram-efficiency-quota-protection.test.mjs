import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('failed chat and pre-output stream failures release their Bram quota reservation', async () => {
  const [migration, helper, chat, stream] = await Promise.all([
    read('supabase/migrations/20270101170000_bram_quota_compensating_release.sql'),
    read('lib/bram/message-quota.ts'),
    read('app/api/chat/route.ts'),
    read('app/api/chat/stream/route.ts'),
  ]);
  assert.match(migration, /used = greatest\(used - 1, 0\)/i);
  assert.match(migration, /grant execute on function public\.release_bram_message_quota[\s\S]*to service_role/i);
  assert.match(helper, /release_bram_message_quota/);
  assert.match(chat, /releaseBramMessageQuota\(bramQuotaReservation\)/);
  assert.match(chat, /buildMode && !completedBuildResult && bramQuotaReservation/);
  assert.match(stream, /!partialText\.trim\(\)[\s\S]*releaseBramMessageQuota/);
});

test('fallback compaction deduplicates system context and budgets tool definitions below 64,000 characters', async () => {
  const [context, route] = await Promise.all([
    read('lib/bram/context-manager.ts'),
    read('app/api/chat/route.ts'),
  ]);
  assert.match(context, /MAX_BRAM_FALLBACK_CONTEXT_CHARS = 64_000/);
  assert.match(context, /new Map\(system\.map/);
  assert.match(context, /compactBramToolDefinitionsForFallback/);
  assert.match(context, /sizeOf\(\[\.\.\.compacted, compact\]\) <= maxChars/);
  assert.match(context, /sizeOf\(\[\.\.\.compacted, minimal\]\) <= maxChars/);
  assert.match(route, /MAX_BRAM_FALLBACK_CONTEXT_CHARS - 12_000/);
  assert.match(route, /compactBramToolDefinitionsForFallback/);
});

test('each public plan enforces the exact file batch ceiling and Founder uses the hard ceiling', async () => {
  const [limits, orchestrator] = await Promise.all([
    read('lib/bram/file-batch-limits.ts'),
    read('lib/ai/tool-orchestrator.ts'),
  ]);
  for (const expected of ['free: 5', 'standard: 10', 'pro: 20', 'team: 25', 'business: 30', 'unlimited: 30']) {
    assert.ok(limits.includes(expected), expected);
  }
  assert.match(limits, /if \(founder\) return 250/);
  assert.match(orchestrator, /getBramFileBatchLimit\(effectiveFilePlan\.key, founderAccess\)/);
  assert.match(orchestrator, /fileEntries\.length > fileBatchLimit/);
  assert.match(orchestrator, /Bundle related files into one save_project_files call/);
});

test('chat-triggered project file saves do not reserve a second Bram message quota', async () => {
  const [orchestrator, deploy] = await Promise.all([read('lib/ai/tool-orchestrator.ts'), read('app/api/build-deploy/route.ts')]);
  assert.doesNotMatch(orchestrator, /reserveBramMessageQuota/);
  assert.match(orchestrator, /x-braverton-chat-build/);
  assert.match(deploy, /chatBuildAuthorized/);
  assert.match(deploy, /!internalBuildWorker && !chatBuildAuthorized && !founderQuotaBypass/);
});
