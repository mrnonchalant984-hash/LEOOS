import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Bram browser tasks are available to authenticated users and queued on the private GitHub Actions runtime', async () => {
  const route = await read('app/api/agents/computer-use/route.ts');
  const adapter = await read('lib/runtime/github-actions.ts');
  const orchestrator = await read('lib/ai/tool-orchestrator.ts');
  const chat = await read('app/api/chat/route.ts');
  assert.doesNotMatch(route, /isPlatformOwner|owner-only/i);
  assert.match(route, /getProfile\(req\)/);
  assert.match(route, /enforceUserRateLimit\(ctx\.user\.id/);
  assert.match(chat, /const browserWorkflow = Boolean\(ctx && !customAgent && isBrowserTaskIntent\(message, typeof project_id === 'string' && PROJECT_ID_RE.test\(project_id\)\)\)/);
  assert.match(orchestrator, /available to Bram for an explicit browser task requested by the signed-in user/);
  assert.doesNotMatch(orchestrator, /owner-authorized browser task|owner account/);
  assert.match(route, /queueGitHubRuntimeJob/);
  assert.match(route, /kind:\s*'browser'/);
  assert.match(route, /operation:\s*'computer_use'/);
  assert.match(route, /poll_url/);
  assert.match(orchestrator, /bram_computer_use_status/);
  assert.ok(orchestrator.includes("app/api/runtime/jobs/[id]/route"));
  assert.match(adapter, /browser:new Set\(\['computer_use','healthcheck'\]\)/);
  assert.match(adapter, /\|\|'LEOOSRUNTIME'/);
  assert.doesNotMatch(route, /BRAM_BROWSER_RUNTIME_URL|BRAM_BROWSER_RUNTIME_TOKEN/);
});

test('browser task archive is bounded to a public starting hostname and a short task', async () => {
  const route = await read('app/api/agents/computer-use/route.ts');
  assert.match(route, /MAX_TASK = 4000/);
  assert.match(route, /public DNS hostname/);
  assert.match(route, /allowedHosts/);
  assert.match(route, /runtime-metadata\.json/);
});

test('private runtime migration permits browser workload rows', async () => {
  const migration = await read('supabase/migrations/20261127120000_private_browser_runtime.sql');
  assert.match(migration, /private_runtime_jobs_kind_check/);
  assert.match(migration, /'browser'/);
});

test('signed runtime callback removes the private task archive after persisting the result', async () => {
  const callback = await read('app/api/internal/runtime/result/route.ts');
  assert.ok(callback.includes("select('id,storage_path,metadata')"));
  assert.match(callback, /screenshot_base64/);
  assert.match(callback, /browser-artifacts/);
  assert.match(callback, /if \(screenshotPath\) await db\.storage\.from\('leo-files'\)\.remove/);
  const statusRoute = await read('app/api/runtime/jobs/[id]/route.ts');
  assert.match(statusRoute, /\/api\/runtime\/jobs\/\$\{encodeURIComponent\(id\)\}\/screenshot/);
  assert.doesNotMatch(statusRoute, /createSignedUrl/);
  assert.match(statusRoute, /browser-artifacts/);
  assert.ok(callback.includes("storage.from('leo-files').remove"));
});

test('consequential browser actions require explicit owner approval', async () => {
  const route = await read('app/api/agents/computer-use/route.ts');
  const approval = await read('app/api/internal/runtime/approval/route.ts');
  const orchestrator = await read('lib/ai/tool-orchestrator.ts');
  assert.match(route, /!\['navigation', 'action'\]\.includes\(String\(pending\.type\)\)/);
  assert.match(approval, /body\.type === 'action'/);
  assert.match(approval, /password\|one-time-code\|credit card\|bank account\|payment details/);
  assert.match(orchestrator, /pauses for explicit owner approval/);
});

test('browser history lists only the signed-in user’s runs and signs private screenshot URLs', async () => {
  const history = await read('app/api/runtime/jobs/route.ts');
  const orchestrator = await read('lib/ai/tool-orchestrator.ts');
  assert.match(history, /eq\('owner_id', auth\.user\.id\)/);
  assert.match(history, /eq\('kind', 'browser'\)/);
  assert.match(history, /getProjectAccess\(auth\.user\.id, auth\.profile, projectId, 'read'\)/);
  assert.match(history, /query = query\.eq\('project_id', projectId\)/);
  assert.match(history, /order\('created_at', \{ ascending: false \}\)/);
  assert.match(history, /createSignedUrl/);
  assert.match(history, /browserResult\?\.step_log/);
  assert.match(history, /browser-artifacts/);
  assert.match(orchestrator, /bram_computer_use_history/);
  assert.match(orchestrator, /\/api\/runtime\/jobs\?limit=/);
  assert.match(orchestrator, /project_id: \{ type: 'string', description: 'Optional project UUID to scope history\.' \}/);
});


test('browser navigation approvals are owner-scoped and can be resumed by the waiting runner', async () => {
  const route = await read('app/api/agents/computer-use/route.ts');
  const approval = await read('app/api/internal/runtime/approval/route.ts');
  const orchestrator = await read('lib/ai/tool-orchestrator.ts');
  assert.match(route, /approval_request/);
  assert.match(route, /eq\('owner_id', ctx\.user\.id\)/);
  assert.match(route, /eq\('status', 'running'\)/);
  assert.match(route, /confirm !== true/);
  assert.match(route, /!\['navigation', 'action'\]\.includes\(String\(pending\.type\)\)/);
  assert.match(approval, /timingSafeEqual/);
  assert.match(approval, /mode === 'request'/);
  assert.match(approval, /!\['request', 'poll'\]\.includes\(body\.mode\)/);
  assert.match(orchestrator, /bram_computer_use_approve/);
  assert.match(orchestrator, /putAsUser/);
});

test('browser approval remains scoped and rejects credential or payment-data actions', async () => {
  const route = await read('app/api/agents/computer-use/route.ts');
  const approval = await read('app/api/internal/runtime/approval/route.ts');
  const orchestrator = await read('lib/ai/tool-orchestrator.ts');
  assert.match(route, /!\['navigation', 'action'\]\.includes\(String\(pending\.type\)\)/);
  assert.match(route, /pending\.type === 'navigation' &&/);
  assert.match(route, /pending\.type === 'action'/);
  assert.match(approval, /!\['request', 'poll'\]\.includes\(body\.mode\)/);
  assert.match(approval, /type, hostname, targetUrl, intent/);
  assert.match(approval, /parsedTarget\.hostname\.toLowerCase\(\) === hostname/);
  assert.match(approval, /Number\.isFinite\(expiresAt\)/);
  assert.match(route, /Number\.isFinite\(expiresAt\)/);
  assert.match(orchestrator, /pauses for explicit owner approval/);
});


test('Bram routes bare public domains to Computer Use without silently enabling web search', async () => {
  const chat = await read('app/api/chat/route.ts');
  assert.match(chat, /const hasDomain =/);
  assert.match(chat, /const browserWorkflow = Boolean\(ctx && !customAgent && isBrowserTaskIntent/);
  assert.match(chat, /for \(const toolName of \['bram_computer_use', 'bram_computer_use_status'\]\)/);
  assert.match(chat, /browserWorkflow && selectedTools\.some\(tool => tool\.name === 'bram_computer_use'\)/);
  assert.match(chat, /!browserWorkflow \|\| explicitWebSearchIntent/);
});