import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Bram reminders and calendar APIs are authenticated, rate-limited and account-scoped', async () => {
  const [reminders, calendar, migration] = await Promise.all([
    read('app/api/bram/reminders/route.ts'),
    read('app/api/bram/calendar/route.ts'),
    read('supabase/migrations/20261206150000_bram_productivity_core.sql'),
  ]);
  assert.match(reminders, /getProfile\(req\)/);
  assert.match(reminders, /eq\('user_id', ctx\.user\.id\)/);
  assert.match(reminders, /validTimezone/);
  assert.match(reminders, /parseRecurrence/);
  assert.match(calendar, /getProfile\(req\)/);
  assert.match(calendar, /eq\('user_id', ctx\.user\.id\)/);
  assert.match(calendar, /end\.getTime\(\) - start\.getTime\(\) > 366/);
  assert.match(calendar, /Array\.isArray\(body\)/);
  assert.match(calendar, /Request origin is invalid/);
  assert.match(reminders, /Request origin is invalid/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /claim_due_bram_reminders/);
  assert.match(migration, /revoke all on public\.bram_reminders from authenticated/);
  assert.match(migration, /revoke all on public\.bram_reminder_deliveries from authenticated/);
  assert.doesNotMatch(migration, /create extension if not exists pg_cron/i);
});

test('Bram reminder delivery uses constant-time scheduler auth and stable email idempotency', async () => {
  const [worker, ops] = await Promise.all([
    read('app/api/cron/bram-productivity/route.ts'),
    read('supabase/ops/bram-productivity-scheduler.sql'),
  ]);
  assert.match(worker, /timingSafeEqual/);
  assert.match(worker, /Idempotency-Key/);
  assert.match(worker, /claim_due_bram_reminders/);
  assert.match(worker, /eq\('lease_owner', worker\)/);
  assert.match(ops, /cron\.alter_job\(job_id := reminder_job_id, active := false\)/);
  assert.match(ops, /bram_scheduler_secret/);
});

test('five-minute scheduler invokes both reminder delivery and durable workflow worker with supported secrets', async () => {
  const [workflow, worker, reminders] = await Promise.all([
    read('.github/workflows/bram-productivity.yml'),
    read('app/api/internal/workflow-worker/route.ts'),
    read('app/api/cron/bram-productivity/route.ts'),
  ]);
  assert.match(workflow, /cron: '\*\/5 \* \* \* \*'/);
  assert.match(workflow, /BRAM_PRODUCTIVITY_SCHEDULER_ENABLED/);
  assert.match(workflow, /BRAM_WORKFLOW_SCHEDULER_ENABLED/);
  assert.match(worker, /BRAM_SCHEDULER_SECRET/);
  assert.match(worker, /WORKFLOW_WORKER_ENABLED/);
  assert.match(reminders, /BRAM_SCHEDULER_SECRET \|\| process\.env\.CRON_SECRET/);
});

test('voice exposes per-stage Server-Timing metrics for latency diagnosis', async () => {
  const voice = await read('app/api/voice/route.ts');
  assert.match(voice, /getGeminiClient\(key, 30_000\)/);
  assert.match(voice, /knowledgePromise = retrieveLeoKnowledge/);
  assert.match(voice, /Server-Timing/);
  assert.match(voice, /transcription;dur=/);
  assert.match(voice, /retrieval;dur=/);
  assert.match(voice, /response;dur=/);
  assert.match(voice, /speech;dur=/);
});

test('daily and weekly workflow schedules are timezone validated and persisted', async () => {
  const [schedule, route, update, migration] = await Promise.all([
    read('lib/workflow-schedule.ts'),
    read('app/api/workflows/route.ts'),
    read('app/api/workflows/[id]/route.ts'),
    read('supabase/migrations/20261206150002_timezone_aware_workflow_scheduler.sql'),
  ]);
  assert.match(schedule, /type: 'daily'/);
  assert.match(schedule, /type: 'weekly'/);
  assert.match(schedule, /new Intl\.DateTimeFormat/);
  assert.match(route, /'manual', 'interval', 'daily', 'weekly'/);
  assert.match(route, /nextWorkflowRunAt/);
  assert.match(update, /nextWorkflowRunAt/);
  assert.match(migration, /'daily'/);
  assert.match(migration, /'weekly'/);
});

test('isolated preview data capabilities are project-bound, short-lived and read-only', async () => {
  const [token, data, component, bridge] = await Promise.all([
    read('app/api/workspaces/[id]/preview/data-token/route.ts'),
    read('app/api/workspaces/[id]/preview/data/route.ts'),
    read('components/BramWorkspacePreview.tsx'),
    read('lib/cloudflare-preview/static-assets.ts'),
  ]);
  assert.match(token, /exp: now \+ 300/);
  assert.match(token, /isVerifiedCloudflareWorkerPreviewUrl/);
  assert.match(token, /getProjectAccess\(context\.user\.id, context\.profile, id, 'read'\)/);
  assert.match(token, /workspaceId = access\.id/);
  assert.match(data, /timingSafeEqual/);
  assert.match(data, /claims\.projectId !== id/);
  assert.match(data, /searchParams\.get\('resource'\) !== 'project_summary'/);
  assert.match(data, /enforceDimensionRateLimit/);
  assert.match(data, /enforceUserRateLimit/);
  assert.doesNotMatch(data, /\.from\([^)]*\)\.(insert|update|delete|rpc)\(/);
  assert.match(component, /braverton:preview-data-capability/);
  assert.match(component, /capability\.previewOrigin/);
  assert.match(bridge, /__BRAVERTON_PREVIEW_CAPABILITY__/);
});

test('Bram can queue isolated previews from authenticated chat and has an evidence-first engineering contract', async () => {
  const [chat, tools, manager, builder] = await Promise.all([
    read('app/api/chat/route.ts'),
    read('lib/ai/tool-orchestrator.ts'),
    read('lib/agents/manager.ts'),
    read('lib/agents/website-builder.ts'),
  ]);
  assert.match(chat, /getBramWebsiteEngineeringContext/);
  assert.match(tools, /name: 'create_project_preview'/);
  assert.match(tools, /name: 'get_project_preview_status'/);
  assert.match(tools, /postAsUser.*api\/workspaces/);
  assert.match(manager, /create_project_preview.*get_project_preview_status/);
  assert.match(builder, /QUALITY GATE/);
  assert.match(builder, /Never copy production environment variables/);
});

test('explicit user declines are handled by the shared build-intent classifier with word boundaries', async () => {
  const chat = await read('app/api/chat/route.ts');
  const intent = await read('lib/agents/workspace-write-intent.ts');
  assert.match(chat, /isExplicitWebsiteBuildRequest/);
  assert.match(intent, /explicitlyDeclinesBuild/);
  assert.match(intent, /if \(explicitlyDeclinesBuild\) return false/);
  assert.ok(intent.includes('const explicitlyDeclinesBuild = /'));
  assert.ok(intent.includes('if (explicitlyDeclinesBuild) return false;'));
});

test('open marketplace disputes serialize against initiating, unknown and pending seller payouts', async () => {
  const guard = await read('supabase/migrations/20261206150001_marketplace_payout_dispute_guard.sql');
  assert.match(guard, /marketplace_orders where id = new\.order_id for update/);
  assert.match(guard, /status in \('initiating','unknown','pending'\)/);
  assert.match(guard, /order has an open dispute/);
  assert.match(guard, /buyer_confirmed_at is not null/);
});

test('marketplace checkout split includes seller delivery and payout uncertainty is preserved', async () => {
  const [checkout, orders] = await Promise.all([
    read('app/api/store/checkout/route.ts'),
    read('app/api/store/orders/route.ts'),
  ]);
  assert.match(checkout, /deliveryBySeller/);
  assert.match(checkout, /sellerDeliveryFee/);
  assert.match(orders, /payoutStatus = error instanceof Error/);
  assert.match(orders, /Transfer started/);
  assert.match(orders, /'unknown'/);
});

test('refund 5xx and inconclusive responses are not marked as definite failures', async () => {
  const route = await read('app/api/admin/store/orders/[id]/refund/route.ts');
  assert.match(route, /response\.status >= 500/);
  assert.match(route, /reconciliation_required: true/);
  assert.match(route, /do not submit another refund/);
});
