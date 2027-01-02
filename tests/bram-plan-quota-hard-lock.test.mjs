import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Supabase quota RPC enforces atomic per-plan counters and exact allowances', async () => {
  const sql = await read('supabase/migrations/20261228200000_bram_plan_quota_hard_lock.sql');
  for (const allowance of ["when 'free' then 10", "when 'standard' then 500", "when 'pro' then 1500", "when 'business' then 5000", "when 'team' then 3000"]) {
    assert.ok(sql.includes(allowance), allowance);
  }
  assert.match(sql, /perform 1 from public\.profiles where id = p_user_id for update/i);
  assert.match(sql, /for update;/i);
  assert.match(sql, /notify pgrst, 'reload schema';/i);
  assert.match(sql, /grant execute on function public\.consume_bram_message_quota[\s\S]*to service_role/i);
});

test('chat and streaming endpoints reserve one model-independent plan quota before provider execution', async () => {
  const [chat, stream, helper] = await Promise.all([
    read('app/api/chat/route.ts'),
    read('app/api/chat/stream/route.ts'),
    read('lib/bram/message-quota.ts'),
  ]);
  assert.match(chat, /reserveBramMessageQuota\(ctx\.user\.id, agentPlan\)/);
  assert.match(stream, /reserveBramMessageQuota\(ctx\.user\.id, plan\)/);
  assert.match(chat, /code: 'PLAN_LIMIT_REACHED'/);
  assert.match(stream, /code: 'PLAN_LIMIT_REACHED'/);
  assert.match(helper, /teamOwnerUserId \|\| userId/);
  assert.match(helper, /getPlanMonthlyUsageWindow/);
  assert.match(helper, /windowStart: window\.start, windowEnd: window\.end/);
  assert.match(helper, /60 \* 60 \* 1000/);
});

test('Bram Lite stream has a Flash fallback, empty-stream retry, and five-second keepalive', async () => {
  const [catalog, stream] = await Promise.all([
    read('lib/ai/model-catalog.ts'),
    read('app/api/chat/stream/route.ts'),
  ]);
  assert.match(catalog, /bram_lite: 'google\/gemini-3\.5-flash-lite'/);
  assert.match(stream, /The selected model returned an empty response stream/);
  assert.match(stream, /AbortSignal\.timeout\(selectedModel\.includes\('flash-lite'\) \? 60_000 : 75_000\)/);
  assert.match(stream, /shouldFallbackOnError: \(\) => !abortController\.signal\.aborted && !receivedAnyChunk/);
  assert.match(stream, /setInterval\([\s\S]*5000\)/);
  assert.match(stream, /: keepalive\\n\\n/);
  assert.match(stream, /type: 'error', message, error: message/);
  const chat = await read('app/api/chat/route.ts');
  assert.match(chat, /const heartbeatId = setInterval\([\s\S]*3000/);
  assert.match(chat, /progressStatuses/);
});

test('Bram explains remote MCP availability without claiming the user has connected a client', async () => {
  const prompt = await read('lib/leo-system-prompt.ts');
  assert.match(prompt, /BRAVERTON REMOTE MCP SUPPORT/);
  assert.match(prompt, /Streamable HTTP transport with OAuth/);
  assert.match(prompt, /Claude, Cursor, and VS Code/);
  assert.match(prompt, /Never claim a client is connected unless/);
  assert.match(prompt, /Braverton SDK Docs.*docs\/sdk/);
});

test('the app locks the composer at quota and handles 429 without duplicating the last user bubble', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /disabled=\{Boolean\(planQuotaLock\?\.reached\)\}/);
  assert.match(widget, /PLAN_LIMIT_REACHED/);
  assert.match(widget, /selectedModel === "auto" \|\| selectedModel === "bram_lite"/);
  assert.match(widget, /last\?\.role === "user" && last\.content === next/);
  assert.match(widget, /text-purple-400 hover:text-purple-300 font-semibold underline underline-offset-2/);
  assert.doesNotMatch(widget, /let streamDone = false/);
  assert.match(widget, /readJsonResponse\(r,/);
  assert.match(widget, /planQuotaLock\.resetsAt/);
  assert.match(widget, /Daily Free limit reached/);
  assert.match(widget, /Monthly Standard limit reached/);
});
