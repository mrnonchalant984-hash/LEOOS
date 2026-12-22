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
  assert.match(source, /MAX_ZIP_EXPANDED_BYTES/);
  assert.match(source, /MAX_ZIP_ENTRY_BYTES/);
  assert.match(source, /getDefaultTextModel/);
});

test('voice reuses the Gemini client and overlaps independent memory and knowledge retrieval', async () => {
  const source = await read('app/api/voice/route.ts');
  const client = await read('lib/ai/gemini-client.ts');
  assert.match(source, /getGeminiClient\(key, 30_000\)/);
  assert.match(source, /knowledgePromise = retrieveLeoKnowledge/);
  assert.match(source, /await knowledgePromise/);
  assert.match(source, /Server-Timing/);
  assert.match(source, /speechMs = Date.now\(\) - speechStartedAt/);
  assert.doesNotMatch(source, /new GoogleGenAI/);
  assert.match(client, /new GoogleGenAI/);
  assert.match(client, /clients\.get/);
});

test('Bram build intent respects explicit user declines', async () => {
  const source = await read('app/api/chat/route.ts');
  const intent = await read('lib/agents/workspace-write-intent.ts');
  assert.match(source, /isExplicitWebsiteBuildRequest/);
  assert.match(intent, /explicitlyDeclinesBuild/);
  assert.match(intent, /if \(explicitlyDeclinesBuild\) return false/);
});


test('Bram reminders and calendar are persisted behind owner-scoped APIs and RLS', async () => {
  const reminders = await read('app/api/bram/reminders/route.ts');
  const calendar = await read('app/api/bram/calendar/route.ts');
  const migration = await read('supabase/migrations/20261206150000_bram_productivity_core.sql');
  assert.match(reminders, /getProfile/);
  assert.match(reminders, /\.eq\('user_id', ctx\.user\.id\)/);
  assert.match(reminders, /validTimezone/);
  assert.match(calendar, /getProfile/);
  assert.match(calendar, /\.eq\('user_id', ctx\.user\.id\)/);
  assert.match(calendar, /endsAt <= startsAt/);
  for (const token of ['bram_reminders','bram_reminder_deliveries','bram_calendar_events','enable row level security','auth.uid()','claim_due_bram_reminders','for update skip locked','service_role']) {
    assert.ok(migration.toLowerCase().includes(token.toLowerCase()), `missing ${token}`);
  }
});

test('Bram scheduler is opt-in and delivery endpoint uses a constant-time secret comparison', async () => {
  const worker = await read('app/api/cron/bram-productivity/route.ts');
  const workflow = await read('.github/workflows/bram-productivity.yml');
  assert.match(worker, /timingSafeEqual/);
  assert.match(worker, /claim_due_bram_reminders/);
  assert.match(worker, /retry_scheduled/);
  assert.match(workflow, /BRAM_PRODUCTIVITY_SCHEDULER_ENABLED == 'true'/);
  assert.match(workflow, /BRAM_SCHEDULER_SECRET/);
});

test('Calendar and reminder tools require explicit specialist capabilities and user intent', async () => {
  const tools = await read('lib/ai/tool-orchestrator.ts');
  const manager = await read('lib/agents/manager.ts');
  const registry = await read('lib/agents/registry.ts');
  assert.match(tools, /bram_calendar_create_event/);
  assert.match(tools, /bram_reminder_create/);
  const chat = await read('app/api/chat/route.ts');
  assert.match(chat, /productivityWorkflow/);
  assert.match(chat, /PRODUCTIVITY: The signed-in user explicitly asked/);
  assert.match(tools, /agentPolicy\?\.agentId && !\['calendar', 'bram'\]/);
  assert.match(manager, /permissions\.has\('calendar_write'\)/);
  assert.match(manager, /permissions\.has\('reminder_write'\)/);
  assert.match(registry, /'reminder_read','reminder_write'/);
  assert.match(registry, /'Bram'.*'calendar_read','calendar_write','reminder_read','reminder_write'/);
  assert.match(registry, /'Calendar Agent'.*false,\['calendar_read'/);
});

test('Preview data capability is short-lived, project-bound and read-only', async () => {
  const token = await read('app/api/workspaces/[id]/preview/data-token/route.ts');
  const data = await read('app/api/workspaces/[id]/preview/data/route.ts');
  assert.match(token, /exp: now \+ 300/);
  assert.match(token, /getProjectAccess\(context\.user\.id, context\.profile, id, 'read'\)/);
  assert.match(token, /workspaceId = access\.id/);
  assert.match(token, /previewOrigin/);
  assert.match(data, /timingSafeEqual/);
  assert.match(data, /project_summary:read/);
  assert.match(data, /claims\.projectId !== id/);
  assert.match(data, /searchParams\.get\('resource'\) !== 'project_summary'/);
  assert.doesNotMatch(data, /\.from\([^)]*\)\.(insert|update|delete|rpc)\(/);
});


test('Workflow scheduling supports timezone-aware daily and weekly triggers without replacing durable workers', async () => {
  const createRoute = await read('app/api/workflows/route.ts');
  const updateRoute = await read('app/api/workflows/[id]/route.ts');
  const schedule = await read('lib/workflow-schedule.ts');
  const migration = await read('supabase/migrations/20261206150002_timezone_aware_workflow_scheduler.sql');
  assert.match(createRoute, /'daily'/);
  assert.match(createRoute, /'weekly'/);
  assert.match(updateRoute, /nextWorkflowRunAt/);
  assert.match(schedule, /Intl\.DateTimeFormat/);
  assert.match(migration, /trigger_config->>'type' in \('interval','daily','weekly'\)/);
  assert.match(migration, /for update skip locked/);
  assert.match(migration, /grant execute on function public\.enqueue_due_workflows/);
});
