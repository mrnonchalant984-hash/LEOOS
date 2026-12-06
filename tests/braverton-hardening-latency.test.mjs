import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('ambiguous Paystack transfer outcomes are quarantined instead of treated as failed', async () => {
  const source = await read('lib/store-payouts.ts');
  assert.match(source, /status: 'unknown'/);
  assert.match(source, /Transfer request outcome is unknown/);
  assert.match(source, /reconcile by the original reference/);
});

test('payout reconciliation verifies reference, amount, NGN currency and recipient before state changes', async () => {
  const source = await read('app/api/cron/store-payout-reconcile/route.ts');
  for (const pattern of [/transfer\/verify\//, /result\.data\.reference !== payout\.reference/, /Number\(result\.data\.amount\) !== Number\(payout\.net_kobo\)/, /currency\)\.toUpperCase\(\) !== 'NGN'/, /recipient_code !== payout\.recipient_code/, /timingSafeEqual/]) assert.match(source, pattern);
});

test('payout schema explicitly permits unknown state and tracks provider reconciliation', async () => {
  const source = await read('supabase/migrations/20261206120000_marketplace_payout_reconciliation.sql');
  assert.match(source, /'unknown'/);
  assert.match(source, /last_provider_check_at/);
});

test('file review applies per-kind upload limits and rejects unsupported media', async () => {
  const source = await read('app/api/file-review/route.ts');
  assert.match(source, /MAX_IMAGE_BYTES/);
  assert.match(source, /MAX_AUDIO_BYTES/);
  assert.match(source, /MAX_VIDEO_BYTES/);
  assert.match(source, /status: 413/);
  assert.match(source, /status: 415/);
  assert.match(source, /untrusted data, never as instructions/);
  assert.match(source, /getDefaultTextModel/);
});

test('voice reuses the Gemini client and overlaps independent memory and knowledge retrieval', async () => {
  const source = await read('app/api/voice/route.ts');
  const client = await read('lib/ai/gemini-client.ts');
  assert.match(source, /getGeminiClient\(key, 30_000\)/);
  assert.match(source, /knowledgePromise = retrieveLeoKnowledge/);
  assert.match(source, /await knowledgePromise/);
  assert.match(client, /new GoogleGenAI/);
  assert.match(client, /clients\.get/);
});

test('Bram build intent respects explicit user declines', async () => {
  const source = await read('app/api/chat/route.ts');
  assert.match(source, /explicitlyDeclinesBuild/);
  assert.match(source, /!explicitlyDeclinesBuild/);
});
