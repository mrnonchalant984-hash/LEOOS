import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const researchRoute = await readFile(new URL('../app/api/research/route.ts', import.meta.url), 'utf8');
const projectSetupRoute = await readFile(new URL('../app/api/setup/projects/route.ts', import.meta.url), 'utf8');
const fallback = await readFile(new URL('../lib/ai/provider-fallback.ts', import.meta.url), 'utf8');
const chatRoute = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const provider = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');

test('research retries transient Gemini failures through the approved Gemini-first fallback chain', () => {
  assert.match(researchRoute, /generateWithExplicitFallback/);
  assert.match(researchRoute, /getSafeFallbackModel/);
  assert.match(researchRoute, /result = outcome\.result/);
  assert.match(researchRoute, /googleGroundedReport = await generateText|groundedOutcome\.result/);
  assert.match(fallback, /\['google', 'groq'\]\.includes\(fallback\.provider\)/);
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
  assert.match(chatRoute, /const maxGroqFallbackInputTokens = buildMode \|\| browserWorkflow \? 16_000 : 4_500;/);
  assert.match(chatRoute, /const estimatedInputTokens = chatImages\.length \|\| webSearchRequested/);
  assert.doesNotMatch(chatRoute, /getSafeFallbackModels\(selectedModel, undefined, false, undefined, undefined, undefined, estimatedInputTokens\)\.filter/);
  assert.match(chatRoute, /allowedFallbackProviders: chatImages\.length \|\| webSearchRequested \? \['google'\] : \['google', 'groq'\]/);
  assert.match(chatRoute, /preferCrossProviderOnTransientFailure: buildMode \|\| browserWorkflow/);
  assert.match(chatRoute, /shouldFallbackOnError: \(\) => !request\.signal\?\.aborted && toolExecutionState\.toolCallCount === 0/);
  assert.match(chatRoute, /providerTimeoutMs: 25_000/);
  assert.match(provider, /getGeminiClient\(apiKey, providerTimeoutMs\)/);
});

test('a Computer Use audit is routed as browser work even before the user supplies its URL', () => {
  assert.match(chatRoute, /const explicitComputerUseRequest = \/\\bcomputer use\\b\/i\.test\(message\)/);
  assert.match(chatRoute, /explicitComputerUseRequest && !isWebsiteWriteIntent\(message\)/);
  assert.match(chatRoute, /preferCrossProviderOnTransientFailure: buildMode \|\| browserWorkflow/);
});
