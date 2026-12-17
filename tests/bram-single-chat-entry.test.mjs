import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Bram has one canonical full-screen chat entry at /app, never a site-wide floating launcher', async () => {
  const chrome = await read('components/StoreChrome.tsx');
  const globalLauncher = await read('components/GlobalLEOWidget.tsx');
  const appPage = await read('app/app/page.tsx');
  const appEntry = await read('components/AppWorkspaceEntry.tsx');

  assert.doesNotMatch(chrome, /GlobalLEOWidget/);
  assert.doesNotMatch(chrome, /Open Bram chat/);
  assert.match(appPage, /AppWorkspaceEntry/);
  assert.match(appEntry, /<LEOWidget full/);
  assert.doesNotMatch(appEntry, /GlobalLEOWidget/);
  assert.match(globalLauncher, /fixed bottom-5 right-5/);
});

test('chat-native workforce has durable run records and reports real specialist activity', async () => {
  const migration = await read('supabase/migrations/20261211180000_bram_chat_native_workforce.sql');
  const runApi = await read('app/api/chat/workforce/[teamId]/run/route.ts');
  const chatApi = await read('app/api/chat/workforce/route.ts');
  const widget = await read('components/LEOWidget.tsx');

  assert.match(migration, /create table if not exists public\.bram_chat_workforce_runs/);
  assert.match(migration, /create table if not exists public\.bram_chat_workforce_run_events/);
  assert.match(migration, /bram_chat_workforce_one_active_run_idx/);
  assert.match(runApi, /export async function GET/);
  assert.match(runApi, /export async function POST/);
  assert.match(runApi, /webSearch: useWeb/);
  assert.match(runApi, /handoffNotes\.join/);
  assert.match(runApi, /agent_completed/);
  assert.match(runApi, /createUserAssistantTools/);
  assert.match(runApi, /safeToolNames/);
  assert.match(runApi, /allowDeployment: false/);
  assert.match(runApi, /allowWorkspaceWrites: canWriteProject/);
  assert.match(runApi, /agent_tool_started/);
  assert.match(chatApi, /bram_chat_workforce_runs/);
  assert.match(widget, /let keepPolling = true/);
  assert.match(widget, /activity\.agents/);
  assert.match(widget, /runData\.outputs\.find/);
});

test('saved chat teams support direct specialist routing and controlled membership changes', async () => {
  const api = await read('app/api/chat/workforce/route.ts');
  const runApi = await read('app/api/chat/workforce/[teamId]/run/route.ts');
  const widget = await read('components/LEOWidget.tsx');

  assert.match(api, /body\?\.action === 'add_agent'/);
  assert.match(api, /body\?\.action === 'remove_agent'/);
  assert.match(api, /A team must keep at least one specialist/);
  assert.match(api, /at most five specialists/);
  assert.match(runApi, /requestedAgentIds/);
  assert.match(runApi, /requestedAgentIds\.includes\(agent\.id\)/);
  assert.match(widget, /mentionedWorkforceAgents/);
  assert.match(widget, /teamMembershipAction/);
  assert.match(widget, /agent_ids: teamRunAgentIds/);
  assert.match(widget, /Mention <span/);
});


test('agent profile drafts normalize prompt aliases and default missing profile details', async () => {
  const api = await read('app/api/chat/workforce/route.ts');
  assert.match(api, /function normalizeAgentDraft/);
  assert.match(api, /'instructions', 'system_prompt', 'systemPrompt', 'prompt', 'goal', 'objective'/);
  assert.match(api, /: `Specialist \$\{index \+ 1\}`;/);
  assert.match(api, /: 'Specialist Team'/);
  assert.doesNotMatch(api, /instructions\.length < 30\) throw new Error\('An agent profile was missing required details\.'/);
});

test('agent and workflow setup does not start the software build progress banner', async () => {
  const widget = await read('components/LEOWidget.tsx');
  const chatApi = await read('app/api/chat/route.ts');
  assert.doesNotMatch(widget, /build-progress|Build progress|Building your project/);
  assert.match(chatApi, /const agentOrWorkflowSetupIntent/);
  assert.match(chatApi, /const explicitBuildIntent = Boolean\(!agentOrWorkflowSetupIntent/);
});


test('chat composer starts compact and expands within a bounded height', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /id="bram-message-input"[\s\S]{0,100}rows=\{1\}/);
  assert.match(widget, /min-h-\[44px\] max-h-\[180px\]/);
  assert.match(widget, /transition-\[height\]/);
});

test('active workforce mentions route directly to the matched teammate persona', async () => {
  const widget = await read('components/LEOWidget.tsx');
  const runApi = await read('app/api/chat/workforce/[teamId]/run/route.ts');
  assert.match(widget, /mentionMatch = next\.match\(/);
  assert.match(widget, /respond_as_agent_id: mentionedAgent\.id/);
  assert.match(runApi, /respond_as_agent_id/);
  assert.match(runApi, /Teammate identity: \$\{agent\.name\}/);
  assert.match(runApi, /You are \$\{agent\.name\}, Braverton specialist/);
});

test('jump-to-latest only appears more than 120px from the bottom', async () => {
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /distanceFromBottom > 120 && messages\.length > 0/);
});

test('MCP workforce agent profiles accept goal or description as instructions aliases', async () => {
  const route = await read('app/mcp/route.ts');
  assert.match(route, /instructionCandidates = \[agent\.instructions, agent\.goal, agent\.description\]/);
});


test('MCP create_agent accepts instructions, goal, or description as its prompt', async () => {
  const server = await read('lib/mcp/server.ts');
  assert.match(server, /goal: z\.string\(\)\.trim\(\)\.max\(4000\)\.optional\(\)/);
  assert.match(server, /const instructionCandidates = \[instructions, goal, description\]/);
  assert.match(server, /const normalizedInstructions = suppliedInstructions\.length >= 30/);
});

test('assistant chat hides tool payloads and exposes only a friendly retry for failed turns', async () => {
  const widget = await read('components/LEOWidget.tsx');
  const route = await read('app/api/chat/route.ts');
  const provider = await read('lib/ai/provider-registry.ts');

  assert.doesNotMatch(widget, /Tool activity · confirmed events/);
  assert.doesNotMatch(widget, /m\.toolStatuses/);
  assert.doesNotMatch(widget, /partial_results/);
  assert.doesNotMatch(widget, /That took a bit too much detail at once/);
  assert.match(widget, /const failureMessage = e instanceof Error \? e\.message\.trim\(\) : ""/);
  assert.match(widget, /Bram couldn't reach the service to complete this request/);
  assert.match(widget, /Try again/);
  assert.match(widget, /partialResponseRef\.current/);
  assert.doesNotMatch(route, /partial_results:/);
  assert.doesNotMatch(route, /Bram could not finish the final response\. These tool results were preserved/);
  assert.match(provider, /Continue the response from exactly where it stopped/);
  assert.match(provider, /continuationRetried/);
  assert.match(provider, /Do not call tools or repeat any actions/);
});
