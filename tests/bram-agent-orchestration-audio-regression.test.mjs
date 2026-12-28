import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const mcpRoute = await readFile(new URL('../app/mcp/route.ts', import.meta.url), 'utf8');
const mcpServer = await readFile(new URL('../lib/mcp/server.ts', import.meta.url), 'utf8');
const voiceRoute = await readFile(new URL('../app/api/voice/route.ts', import.meta.url), 'utf8');
const providerRegistry = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
const toolOrchestrator = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const entitlements = await readFile(new URL('../lib/agents/entitlements.ts', import.meta.url), 'utf8');

test('MCP direct and approval-resume agent executions preserve the authenticated request context', () => {
  assert.match(mcpRoute, /runAgent\(staticAgent,[\s\S]{0,300}request(?:,|\s*\})/);
  assert.match(mcpRoute, /runAgent\(agent,[\s\S]{0,500}request(?:,|\s*\})/);
});

test('MCP agent invocation accepts a structured project UUID and validates workspace ownership', () => {
  assert.match(mcpServer, /project_id:\s*z\.string\(\)\.uuid\(\)\.optional\(\)/);
  assert.match(mcpServer, /project_id, idempotency_key/);
  assert.match(mcpRoute, /projects\.getProjectFiles\(userId, input\.project_id\)/);
  assert.match(mcpRoute, /SERVER-VERIFIED OWNED WORKSPACE/);
});

test('Bram voice uses dedicated transcription and current TTS model defaults through shared chat orchestration', () => {
  assert.doesNotMatch(voiceRoute, /LEO_GEMINI_AUDIO_MODEL\?\.trim\(\)\s*\|\|/);
  assert.ok(voiceRoute.includes("const ttsModel = 'gemini-3.8-flash-lite-tts'"));
  assert.ok(voiceRoute.includes("const audioModel = 'gemini-3.1-flash-lite'"));
  assert.match(voiceRoute, /configuredTtsModel && configuredTtsModel !== ttsModel/);
  assert.match(voiceRoute, /createUserAssistantTools\(ctx\.user\.id/);
  assert.match(voiceRoute, /getLeoSystemPrompt\(\)/);
  assert.match(voiceRoute, /allowSpecialistExecution: allowVoiceSpecialists/);
  assert.match(voiceRoute, /executeBramSpecialistTeam\(/);
  assert.match(voiceRoute, /Bram remains the single central orchestrator/);
});

const manager = await readFile(new URL('../lib/agents/manager.ts', import.meta.url), 'utf8');
const chatRoute = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');

test('main chat routes substantive tasks through Bram and the plan-authorized specialist team', () => {
  assert.match(chatRoute, /agentOrchestrationWorkflow/);
  assert.match(chatRoute, /allowSpecialistExecution: agentOrchestrationWorkflow/);
  assert.match(chatRoute, /executeBramSpecialistTeam\(/);
  assert.match(chatRoute, /BRAM SPECIALIST ORCHESTRATION/);
  assert.match(manager, /export async function executeBramSpecialistTeam/);
});

test('Bram specialist delegation enforces per-plan access and read-only specialist execution', () => {
  assert.match(manager, /meta\.allowedAgentIds/);
  assert.match(manager, /not included in this account plan/);
  assert.match(manager, /READ_ONLY_CAPABILITIES/);
  assert.match(manager, /read_only_specialist_handoff/);
  assert.match(manager, /request: meta\.request/);
});

test('missing tool registration returns actionable diagnostics instead of a generic unavailable message', () => {
  assert.match(providerRegistry, /A requested capability is not available for this request/);
  assert.doesNotMatch(providerRegistry, /The model requested tool/);
});

test('specialist handoff payloads are bounded to four agents and eight thousand task characters', () => {
  assert.match(toolOrchestrator, /maxLength: 8000/);
  assert.match(toolOrchestrator, /maxItems: 4/);
  assert.match(manager, /at most four specialists per task/);
});

test('Bram limits each chat request to one bounded specialist batch', () => {
  assert.match(chatRoute, /specialistDelegationCount >= 1/);
  assert.match(chatRoute, /one specialist batch per chat request/);
});


test('Bram routes audio, MCP, integration and operational audits to relevant specialists', () => {
  assert.match(manager, /audio\|voice\|speech\|transcri/);
  assert.match(manager, /mcp\|oauth\|integration\|webhook/);
  assert.match(manager, /platform status\|network\|provider\|queue\|worker/);
  assert.match(manager, /if \(!picks\.length\) add\('project-manager'\)/);
});

test('Pro, Team and Business plans include their configured specialist agents', () => {
  assert.match(entitlements, /'research', 'qa'/);
  assert.match(entitlements, /'deep-research', 'github', 'database', 'devops'/);
  assert.match(entitlements, /if \(plan === 'pro' \|\| plan === 'team'\) return \[\.\.\.PRO_AGENT_IDS\]/);
});

test('specialist runs are linked to a durable Bram parent and survive individual child failures', () => {
  assert.match(manager, /execution_mode: 'central_orchestration'/);
  assert.match(manager, /parent_run_id: parentRunId/);
  assert.match(manager, /Promise\.all\(candidates\.map/);
  assert.match(manager, /Could not create an audited child run/);
  assert.match(manager, /failed_count/);
});

test('plan-entitled specialists can be delegated as read-only copies without unlocking their original write privileges', () => {
  assert.match(manager, /if \(agent && \(owner \|\| allowedAgentIds\?\.includes\(id\)\)\) picks\.push\(id\)/);
  assert.match(manager, /ownerOnly: false/);
  assert.match(manager, /permissions: \['read'\]/);
  assert.match(manager, /READ_ONLY_CAPABILITIES\.has\(capability\)/);
});

test('voice specialist requests take priority over the direct web-search shortcut', () => {
  assert.match(voiceRoute, /if \(allowVoiceSpecialists \|\| asksWebsiteResearch\)/);
});

test('MCP omits absent optional workspace IDs while retaining caller context', () => {
  assert.match(mcpServer, /\{ agent_id, task, context, \.\.\.\(project_id \? \{ project_id \} : \{\}\), idempotency_key \}/);
});
