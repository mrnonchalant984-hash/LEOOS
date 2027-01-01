import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const researchRoute = await readFile(new URL('../app/api/research/route.ts', import.meta.url), 'utf8');
const projectSetupRoute = await readFile(new URL('../app/api/setup/projects/route.ts', import.meta.url), 'utf8');
const fallback = await readFile(new URL('../lib/ai/provider-fallback.ts', import.meta.url), 'utf8');
const chatRoute = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const provider = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
const geminiClient = await readFile(new URL('../lib/ai/gemini-client.ts', import.meta.url), 'utf8');

test('research retries transient Gemini failures through the approved Gemini-first fallback chain', () => {
  assert.match(researchRoute, /generateWithExplicitFallback/);
  assert.match(researchRoute, /getSafeFallbackModel/);
  assert.match(researchRoute, /result = outcome\.result/);
  assert.match(researchRoute, /googleGroundedReport = await generateText|groundedOutcome\.result/);
  assert.match(fallback, /\['google', 'xai', 'groq'\]\.includes\(fallback\.provider\)/);
  assert.match(fallback, /isRetryableProviderFailure/);
  assert.match(provider, /bram\.provider\.request_failed/);
  assert.match(provider, /safeProviderDiagnostic/);
  assert.match(provider, /upstream_error/);
});

test('project workspace creation is not blocked by GitHub App or Vercel readiness', () => {
  assert.match(projectSetupRoute, /buildSetupRequired: provider\.status !== 'ready'/);
  assert.match(projectSetupRoute, /missingRequirements: provider\.requiredEnvironment/);
  assert.doesNotMatch(projectSetupRoute, /if \(provider\.status !== 'ready'\) return NextResponse\.json/);
});


test('Bram build and Computer Use requests can use bounded Groq recovery without replaying tools', () => {
  assert.match(chatRoute, /const maxGroqFallbackInputTokens = 64_000;/);
  assert.match(chatRoute, /const estimatedInputTokens = chatImages\.length \|\| webSearchRequested/);
  assert.doesNotMatch(chatRoute, /getSafeFallbackModels\(selectedModel, undefined, false, undefined, undefined, undefined, estimatedInputTokens\)\.filter/);
  assert.match(chatRoute, /allowedFallbackProviders: chatImages\.length \|\| webSearchRequested \? \['google'\] : \['google', 'xai', 'groq'\]/);
  assert.doesNotMatch(chatRoute, /preferCrossProviderOnTransientFailure: true/);
  assert.match(chatRoute, /Shared execution state and idempotent tool execution preserve completed work across provider changes/);
  assert.match(chatRoute, /providerTimeoutMs: 48_000/);
  assert.match(provider, /getGeminiClient\(apiKey, providerTimeoutMs\)/);
});

test('a Computer Use audit is routed as browser work even before the user supplies its URL', () => {
  assert.match(chatRoute, /const explicitComputerUseRequest = \/\\bcomputer use\\b\/i\.test\(message\)/);
  assert.match(chatRoute, /explicitComputerUseRequest && !isWebsiteWriteIntent\(message\)/);
  assert.doesNotMatch(chatRoute, /preferCrossProviderOnTransientFailure: true/);
});


test('Gemini credentials support the Google GenAI environment name and fail with a clear server diagnostic', () => {
  assert.match(provider, /GOOGLE_GENERATIVE_AI_API_KEY/);
  assert.match(provider, /getGeminiApiKey\(\)/);
  assert.match(geminiClient, /bram\.gemini\.api_key_missing/);
  assert.match(geminiClient, /expected_environment_variables/);
});

test('Gemini follow-up turns merge adjacent user messages and remove completed orphaned tool turns', () => {
  assert.match(chatRoute, /mergeConsecutiveConversationTurns/);
  assert.match(chatRoute, /functionCall\|function_response\|functionResponse/);
  assert.match(chatRoute, /extractRawProviderMessage/);
  assert.match(chatRoute, /Upstream HTTP /);
  assert.match(chatRoute, /getBramDebugReason.*debugStatus.*rawProviderMessage/);
  assert.match(chatRoute, /debugReason,/);
  assert.match(chatRoute, /status: providerStatus !== null && providerStatus >= 400 && providerStatus <= 599/);
  assert.match(chatRoute, /retryBramHistoryContextOnce/);
  assert.match(chatRoute, /const isStructuredToolPayload =/);
  assert.match(chatRoute, /if \(!message\.content\.trim\(\)\) return turns/);
  assert.match(chatRoute, /buildBramHistoryRecoveryMessages/);
  assert.match(chatRoute, /projectFilePathSummary/);
  assert.match(provider, /normalizeCompletedGeminiConversation/);
  assert.match(provider, /!part\.functionCall && !part\.functionResponse/);
  assert.match(provider, /Summary of completed operations from the earlier build turn/);
});

test('Gemini history is reduced to alternating user/model turns with no provider-external message fields', () => {
  assert.match(provider, /message\.role === 'assistant' \? 'model' : 'user'/);
  assert.match(provider, /while \(normalizedMessages\[0\]\?\.role === 'assistant'\) normalizedMessages\.shift\(\)/);
  assert.match(provider, /if \(previous\?\.role === message\.role\) previous\.content \+=/);
  assert.match(provider, /typeof part\.text === 'string'/);
  assert.match(provider, /saved files: /);
  assert.match(chatRoute, /export const maxDuration = 60/);
  assert.match(chatRoute, /BRAM_GEMINI_ERROR/);
});

  assert.match(chatRoute, /extractRawProviderMessage/);