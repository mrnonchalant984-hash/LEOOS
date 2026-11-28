import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const mcpRoute = await readFile(new URL('../app/mcp/route.ts', import.meta.url), 'utf8');
const mcpServer = await readFile(new URL('../lib/mcp/server.ts', import.meta.url), 'utf8');
const voiceRoute = await readFile(new URL('../app/api/voice/route.ts', import.meta.url), 'utf8');

test('MCP direct and approval-resume agent executions preserve the authenticated request context', () => {
  assert.match(mcpRoute, /runAgent\(staticAgent,[\s\S]{0,220}request\s*\}/);
  assert.match(mcpRoute, /runAgent\(agent,[\s\S]{0,260}request\s*\}/);
});

test('MCP agent invocation accepts a structured project UUID and validates workspace ownership', () => {
  assert.match(mcpServer, /project_id:\s*z\.string\(\)\.uuid\(\)\.optional\(\)/);
  assert.match(mcpServer, /project_id, idempotency_key/);
  assert.match(mcpRoute, /projects\.getProjectFiles\(userId, input\.project_id\)/);
  assert.match(mcpRoute, /SERVER-VERIFIED OWNED WORKSPACE/);
});

test('Bram voice uses dedicated transcription and current TTS model defaults through shared chat orchestration', () => {
  assert.match(voiceRoute, /LEO_GEMINI_AUDIO_MODEL\?\.trim\(\) \|\| 'gemini-3\.5-transcribe'/);
  assert.match(voiceRoute, /LEO_GEMINI_TTS_MODEL\?\.trim\(\) \|\| 'gemini-3\.8-flash-tts'/);
  assert.match(voiceRoute, /createUserAssistantTools\(ctx\.user\.id/);
  assert.match(voiceRoute, /getLeoSystemPrompt\(\)/);
});
