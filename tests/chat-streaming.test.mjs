import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const provider = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
const route = await readFile(new URL('../app/api/chat/stream/route.ts', import.meta.url), 'utf8');
const fullRoute = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const telemetry = await readFile(new URL('../lib/bram/telemetry.ts', import.meta.url), 'utf8');
const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');

test('Gemini streaming uses provider chunks and captures final usage without faking token reveal', () => {
  assert.match(provider, /generateContentStream\(/);
  assert.match(provider, /getGeminiClient\(apiKey, providerTimeoutMs\)/);
  assert.doesNotMatch(provider, /new GoogleGenAI\(/);
  assert.match(provider, /duration_ms: Date\.now\(\) - toolStartedAt/);
  assert.match(provider, /for await \(const chunk of stream\)/);
  assert.match(provider, /retryStreamBeforeFirstChunk/);
  assert.match(provider, /emit\(text\)/);
  assert.match(provider, /normalizeUsage\(inputTokens, outputTokens, cachedContentTokens\)/);
});

test('stream endpoint authenticates, rate limits, checks chat ownership, persists only completed output, and emits SSE events', () => {
  assert.match(route, /getProfile\(req\)/);
  assert.match(route, /enforceUserRateLimit/);
  assert.match(route, /enforceLeoCodeDailyQuota/);
  assert.match(route, /chat\.user_id !== ctx\.user\.id/);
  assert.match(route, /generateTextStream\(/);
  assert.match(route, /generateWithExplicitFallback/);
  assert.match(route, /modelStreamText \+= chunk;/);
  assert.match(route, /if \(chunk\.trim\(\) && !receivedAnyChunk\)/);
  assert.match(route, /bram\.chat\.stream\.first_token/);
  assert.match(route, /provider_ttft_ms/);
  assert.match(route, /request_ttft_ms/);
  assert.match(route, /preflight_ms/);
  assert.match(route, /safeEmitter\.push\(chunk\)/);
  assert.match(route, /requestedBramPreference\.trim\(\)\.toLowerCase\(\) === 'auto' && isProviderConfigured\('google'\) \? bramRoute\.model/);
  assert.match(route, /const chatQuery = db\.from\('chats_v2'\)/);
  assert.match(route, /const memoriesQuery = db\.from\('user_memories'\)/);
  assert.match(route, /\.limit\(50\)\s*\.then\(result => result\)/);
  assert.match(route, /stage_timings_ms/);
  assert.match(route, /AbortSignal\.timeout\(selectedModel\.includes\('flash-lite'\) \? 60_000 : 75_000\)/);
  assert.match(route, /shouldFallbackOnError: \(\) => !abortController\.signal\.aborted && !receivedAnyChunk/);
  assert.match(route, /partial_text_preserved: partialSaved/);
  assert.match(route, /persistAssistant\(partialText\)/);
  assert.match(route, /getSafeFallbackModel/);
  assert.match(route, /type: 'delta'/);
  assert.match(route, /type: 'done'/);
  assert.match(route, /type: 'error'/);
  assert.match(route, /cancel\(\) \{ abortController\.abort/);
  assert.match(route, /\.update\(\{ messages: updated/);
});

test('Bram UI consumes server-sent deltas, supports cancellation, and displays real thinking state', () => {
  assert.match(widget, /fetch\("\/api\/chat\/stream"/);
  assert.match(widget, /reader\.read\(\)/);
  assert.match(widget, /streamedText \+= event\.text/);
  assert.match(widget, /receivedDone/);
  assert.match(widget, /response stream ended before completion/);
  assert.match(widget, /function stopGeneration\(\)/);
  assert.match(widget, /chatAbortController\.current\?\.abort\(\)/);
  assert.match(widget, /const \[activityLabel, setActivityLabel\] = useState\("Thinking"\)/);
  assert.match(widget, /setActivityLabel\("Thinking"\)/);
});


test('Bram streams multimodal chat responses for up to seven owner-verified image attachments', () => {
  assert.match(route, /image_asset_ids\?: unknown/);
  assert.match(route, /imageAssetIds\.length > 7/);
  assert.match(route, /metadata\.chat_image !== true/);
  assert.match(route, /inspectImageUpload\(bytes, asset\.mime_type\)/);
  assert.match(route, /images: chatImages\.map\(\(\{ mimeType, data \}\) => \(\{ mimeType, data \}\)\)/);
  assert.match(route, /image_asset_ids: imageAssetIds, images: attachedImageCards/);
  assert.doesNotMatch(widget, /!attachedImages\.length && !isCurrentResearchRequest/);
  assert.match(widget, /image_asset_ids: attachedImages\.map\(image => image\.assetId\)/);
});

test('Groq fallback uses real SSE deltas rather than emitting a completed response as one chunk', () => {
  const streamStart = provider.indexOf('async function generateTextStreamUnchecked');
  const groqStart = provider.indexOf("if (resolved.provider === 'groq')", streamStart);
  const groqBranch = provider.slice(groqStart, provider.indexOf("if (resolved.provider !== 'google')", groqStart));
  assert.match(groqBranch, /stream: true/);
  assert.match(groqBranch, /stream_options: \{ include_usage: true \}/);
  assert.match(groqBranch, /delta\?\.content/);
  assert.match(groqBranch, /retryStreamBeforeFirstChunk/);
  assert.match(groqBranch, /streaming response ended before its completion marker/);
  assert.match(groqBranch, /recordModelHealth\(resolved\.model, true\)/);
  assert.doesNotMatch(groqBranch, /generateText\(request\)/);
});

test('full Bram chat measures orchestration stages, overlaps independent retrieval, and defers telemetry writes', () => {
  assert.match(fullRoute, /const traceStageTimings: Record<string, number>/);
  assert.match(fullRoute, /Promise\.all\(\[projectContextTask, knowledgeContextTask\]\)/);
  assert.match(fullRoute, /markTraceStage\('tool_registry_setup'\)/);
  assert.match(fullRoute, /markTraceStage\('provider_generation'\)/);
  assert.match(fullRoute, /stage_timings_ms: traceStageTimings/);
  assert.match(fullRoute, /after\(async \(\) => \{[\s\S]*recordBramTrace\(completedTrace\)/);
  assert.match(fullRoute, /recordBramExecutionEvent\(completedEvent\)/);
  assert.match(telemetry, /stage_timings_ms:Object\.fromEntries/);
});
