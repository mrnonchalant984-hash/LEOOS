import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getBramModelOptions, resolveModel } from '../lib/ai/model-catalog.ts';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Bram model preferences map to the existing approved backend model IDs', () => {
  assert.deepEqual(resolveModel('bram_lite'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('bram_fast'), { provider: 'google', model: 'gemini-3.5-flash-lite' });
  assert.deepEqual(resolveModel('bram_pro'), { provider: 'google', model: 'gemini-4-hydrogen' });
  assert.equal(resolveModel('google/gemini-3.5-flash-lite').model, 'gemini-3.5-flash-lite');
  assert.equal(resolveModel('google/gemini-3.5-flash-lite').model, 'gemini-3.5-flash-lite');
  const options = getBramModelOptions();
  assert.deepEqual(options.map(item => item.name), ['Auto', 'Bram Lite', 'Bram Fast', 'Bram Pro']);
  assert.equal(options[0].recommended, true);
});

test('the customer model API and selector expose branded labels, not provider names or backend slugs', () => {
  const api = read('app/api/models/route.ts');
  const ui = read('components/LEOWidget.tsx');
  assert.match(api, /getBramModelOptions\(\)/);
  assert.doesNotMatch(api, /getModelProviderStatus|credential_present|provider:/);
  assert.match(ui, /item\.name/);
  assert.match(ui, /\.description/);
  assert.match(ui, /Response speed/);
  assert.match(ui, /Fast/);
  assert.match(ui, /Deep/);
  const selector = ui.slice(ui.indexOf('leo-model-select') - 300, ui.indexOf('leo-model-select') + 900);
  assert.doesNotMatch(selector, /item\.provider|item\.model|Gemini|Groq|Free tier|primary fallback|secondary fallback|lightweight fallback/);
});

test('chat and stream routes resolve branded preferences server-side and preserve fallback routing', () => {
  const chat = read('app/api/chat/route.ts');
  const stream = read('app/api/chat/stream/route.ts');
  const catalog = read('lib/ai/model-catalog.ts');
  const fallback = read('lib/ai/provider-fallback.ts');
  assert.match(chat, /resolveModel\(selectedModel\)/);
  assert.match(stream, /resolveModel\(body\.model\.trim\(\)\)/);
  assert.match(catalog, /bram_lite: 'google\/gemini-3\.5-flash-lite'/);
  assert.match(catalog, /bram_fast: 'google\/gemini-3\.5-flash-lite'/);
  assert.match(catalog, /bram_pro: 'google\/gemini-4-hydrogen'/);
  assert.match(catalog, /'google\/gemini-3.5-flash-lite'/);
  assert.match(fallback, /getSafeFallbackModels/);
  assert.match(chat, /getSafeFallbackModels\(selectedModel/);
});

test('thread context keeps fifteen recent messages and injects the stored summary', () => {
  const context = read('lib/bram/context-manager.ts');
  const chat = read('app/api/chat/route.ts');
  const stream = read('app/api/chat/stream/route.ts');
  const migration = read('supabase/migrations/20261227210000_bram_context_memory_founder_metrics.sql');
  assert.match(context, /const RECENT_TURNS = 15/);
  assert.match(context, /persistedSummary = ''/);
  assert.match(chat, /conversation_summary/);
  assert.match(chat, /buildBramConversationContext\(providerHistory, message, conversationSummary, \{ model: selectedModel \}\)/);
  assert.match(stream, /conversation_summary/);
  assert.match(migration, /add column if not exists conversation_summary text/);
  assert.match(migration, /summary_message_count integer not null default 0/);
});

test('background memory worker summarizes old turns and extracts opt-in durable memories', () => {
  const chat = read('app/api/chat/route.ts');
  const stream = read('app/api/chat/stream/route.ts');
  const voice = read('app/api/voice/route.ts');
  const worker = read('app/api/cron/bram-memory/route.ts');
  const migration = read('supabase/migrations/20261227210000_bram_context_memory_founder_metrics.sql');
  assert.match(chat, /job_type: 'memory_extraction'/);
  assert.match(chat, /job_type: 'conversation_summary'/);
  assert.match(stream, /bram_memory_jobs/);
  assert.match(worker, /FAST_MODEL = 'google\/gemini-3\.5-flash-lite'/);
  assert.match(worker, /generateWithExplicitFallback/);
  assert.match(worker, /memory_auto_capture_enabled/);
  assert.match(worker, /conversation_summary/);
  assert.ok(chat.includes('after(async () =>'));
  assert.ok(stream.includes('after(async () =>'));
  assert.ok(voice.includes('after(async () =>'));
  assert.match(migration, /create table if not exists public\.bram_memory_jobs/);
  assert.match(migration, /unique \(conversation_id, job_type, source_message_count\)/);
});

test('long-term memory has strict owner and project-owner RLS and preserves legacy memories', () => {
  const migration = read('supabase/migrations/20261227210000_bram_context_memory_founder_metrics.sql');
  const memoryApi = read('app/api/memory/route.ts');
  const chat = read('app/api/chat/route.ts');
  const voice = read('app/api/voice/route.ts');
  assert.match(migration, /create table if not exists public\.user_memories/);
  for (const type of ['preference', 'project_fact', 'instruction']) assert.ok(migration.includes(type));
  assert.match(migration, /alter table public\.user_memories enable row level security/);
  assert.match(migration, /auth\.uid\(\)\) = user_id/);
  assert.match(migration, /p\.id = user_memories\.project_id/);
  assert.match(migration, /insert into public\.user_memories/);
  assert.match(migration, /from public\.leo_memories/);
  assert.match(memoryApi, /from\('user_memories'\)/);
  assert.match(memoryApi, /\.delete\(/);
  assert.match(chat, /What do you remember|what do you remember/);
  assert.match(chat, /forgetMatch/);
  assert.match(chat, /rememberMatch/);
  assert.match(voice, /from\('user_memories'\)/);
});

test('memory commands do not require an AI provider and only delete matching entries for the signed-in user', () => {
  const chat = read('app/api/chat/route.ts');
  assert.match(chat, /if \(memoryCommandReply\) \{\s*selectedModel = 'local\/memory'/);
  assert.match(chat, /\.delete\(\)\.eq\('user_id', ctx\.user\.id\)\.in\('id', matches\.map/);
  assert.match(chat, /Saved\. I’ll use that context in future chats/);
});

test('founder metrics are registered only for authenticated founders and re-authorized at execution', () => {
  const chat = read('app/api/chat/route.ts');
  const tools = read('lib/ai/tool-orchestrator.ts');
  const prompt = read('lib/leo-system-prompt.ts');
  assert.match(chat, /ctx\?\.user\?\.email\?\.toLowerCase\(\) === 'leonardudoh5@gmail\.com'/);
  assert.match(chat, /ctx\?\.profile\?\.role === 'founder'/);
  assert.match(chat, /allowFounderMetrics: isFounder/);
  assert.match(tools, /if \(options\?\.allowFounderMetrics === true\)/);
  assert.match(tools, /db\.auth\.admin\.getUserById\(userId\)/);
  assert.match(tools, /profile\?\.role === 'founder'/);
  assert.match(tools, /db\.rpc\('get_founder_metrics'\)/);
  assert.match(prompt, /Only a server-verified founder may access aggregate platform metrics/);
  assert.match(chat, /call get_founder_metrics/);
});

test('founder analytics SQL is aggregate-only, invoker-secured and executable only by service role', () => {
  const migration = read('supabase/migrations/20261227210000_bram_context_memory_founder_metrics.sql');
  assert.match(migration, /create or replace function public\.get_founder_metrics\(\)/);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /cache_hit_status/);
  assert.match(migration, /cardinality\(error_codes\)/);
  assert.match(migration, /public\.website_projects/);
  assert.match(migration, /public\.project_builds/);
  assert.doesNotMatch(migration, /create or replace function[\s\S]{0,300}security definer/i);
  assert.match(migration, /revoke all on function public\.get_founder_metrics\(\) from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.get_founder_metrics\(\) to service_role/);
  for (const table of ['profiles', 'projects', 'deployment_events', 'subscriptions', 'ai_usage', 'bram_executions']) {
    assert.ok(migration.includes('public.' + table));
  }
});

test('image generation remains in the active tool array for every model selection', () => {
  const route = read('app/api/chat/route.ts');
  const ui = read('components/LEOWidget.tsx');
  assert.match(route, /const imageGenerationTool: AssistantTool/);
  assert.match(route, /const selectedTools = \[/);
  assert.match(route, /imageGenerationTool,/);
  assert.match(route, /generateMultipleAndPersistImages/);
  assert.match(route, /Bram image generation is missing required server configuration/);
  assert.match(route, /regardless of the selected Bram model/);
  assert.match(route, /toolName === 'generate_image' && \/not configured/);
  assert.match(ui, /const imageIntent =/);
  assert.match(ui, /const shouldStream =[^\n]*!imageIntent/);
});

test('provider failures and fallback diagnostics stay out of customer-facing error messages', () => {
  const chat = read('app/api/chat/route.ts');
  const stream = read('app/api/chat/stream/route.ts');
  assert.match(chat, /getBramProviderErrorMessage\(e\.statusCode, e\.message\)/);
  assert.match(stream, /getBramProviderErrorMessage\(error\.statusCode, error\.message\)/);
  assert.doesNotMatch(stream, /error: error\.message/);
});

test('official internal routes and legal policy remain aligned', () => {
  const guardrails = read('lib/bram/guardrails.ts');
  const prompt = read('lib/leo-system-prompt.ts');
  for (const route of ['/pricing', '/privacy', '/terms', '/refund-policy', '/docs', '/about', '/contact']) assert.ok(guardrails.includes(route));
  for (const plan of ['Standard', 'Pro', 'Business', 'Team']) assert.ok(prompt.includes(plan));
  assert.match(prompt, /90-day hosting trial/);
  assert.match(prompt, /₦5,000\/month/);
  assert.match(prompt, /Google Gemini/);
  assert.match(prompt, /Supabase/);
});
