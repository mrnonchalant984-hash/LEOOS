import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readJsonResponse } from '../lib/ai/read-json-response.ts';

test('Bram response parser safely handles a Vercel HTML error page', async () => {
  const response = new Response('<!DOCTYPE html><html><body>Not Found</body></html>', {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
  const result = await readJsonResponse(response, 'Check the deployment.');
  assert.deepEqual(result.data, {});
  assert.match(result.error ?? '', /HTTP 404/);
  assert.match(result.error ?? '', /HTML page instead of JSON/);
  assert.match(result.error ?? '', /Check the deployment/);
  assert.doesNotMatch(result.error ?? '', /Not Found/);
});

test('Bram response parser preserves structured JSON API errors', async () => {
  const response = Response.json({ error: 'Provider temporarily unavailable', code: 'provider_unavailable' }, { status: 503 });
  const result = await readJsonResponse(response);
  assert.deepEqual(result.data, { error: 'Provider temporarily unavailable', code: 'provider_unavailable' });
  assert.equal(result.error, undefined);
});

test('Bram response parser rejects malformed and empty response bodies safely', async () => {
  for (const body of ['{not-json', '']) {
    const response = new Response(body, { status: 502, headers: { 'content-type': 'application/json' } });
    const result = await readJsonResponse(response);
    assert.deepEqual(result.data, {});
    assert.match(result.error ?? '', /HTTP 502/);
    assert.match(result.error ?? '', /invalid or empty JSON/);
  }
});

test('Bram response parser rejects an empty JSON object on HTTP 200', async () => {
  const result = await readJsonResponse(Response.json({}));
  assert.deepEqual(result.data, {});
  assert.match(result.error ?? '', /HTTP 200/);
  assert.match(result.error ?? '', /invalid or empty JSON/);
});

test('Bram chat route retains JSON error responses for provider and unexpected failures', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(route, /error: getBramProviderErrorMessage/);
  assert.match(route, /error: getBramProviderErrorMessage/);
  assert.doesNotMatch(route, /return NextResponse\.json\(\{ error: e\.message \}/);
  assert.match(route, /error: 'Bram could not complete this request\. The execution or checkpoint step failed\.'/);
  assert.ok(route.includes('const classification = classifyBramError(outerStatus ??'));
  assert.ok(route.includes('debugReason'));
  assert.ok(route.includes('status: providerStatus !== null && providerStatus >= 400 && providerStatus <= 599'));
  assert.match(route, /classifyBramError\(error\.statusCode, error\.message/);
});

test('Bram build responses enforce token completion and the route execution window', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const provider = await readFile(new URL('../lib/ai/provider-registry.ts', import.meta.url), 'utf8');
  assert.match(route, /export const maxDuration = 60/);
  assert.match(route, /export const dynamic = "force-dynamic"/);
  assert.match(route, /maxOutputTokens: fastInitialBuildMode \? 16384/);
  assert.match(route, /failOnMaxTokens: buildMode/);
  assert.match(provider, /request\.failOnMaxTokens/);
  assert.match(provider, /Response exceeded token limit/);
  assert.match(route, /finishReason: \/Response exceeded token limit/);
});


test('Bram streamed chat emits a final SSE result and the client parses frames incrementally', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  assert.match(route, /req\.headers\.get\('x-braverton-stream'\) !== '1'/);
  assert.match(route, /new ReadableStream<Uint8Array>/);
  assert.match(route, /writeEvent\('progress'/);
  assert.match(route, /writeEvent\(isError \? 'error' : 'done'/);
  assert.match(route, /previewReady: !isError && Boolean\(projectId && files\.length > 0\)/);
  assert.match(route, /cancel\(\)[\s\S]*?clearInterval\(heartbeat\)/);
  assert.match(route, /'Content-Type': 'text\/event-stream; charset=utf-8'/);
  assert.match(route, /'X-Accel-Buffering': 'no'/);
  assert.match(widget, /r\.body\.getReader\(\)/);
  assert.match(widget, /frameType === "done"/);
  assert.match(widget, /d\.previewReady === true/);
  assert.match(widget, /readJsonResponse\(r,/);
});

test('Bram routes explicit code generation to Builder unless live web facts are requested', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  assert.match(route, /function isExplicitCodeGenerationPrompt/);
  assert.match(route, /specialistRole: 'builder'/);
  assert.match(route, /!codeGenerationIntent \|\| explicitLiveLookupRequested/);
  assert.match(route, /const webSearchRequested = [\s\S]*?!codeGenerationIntent \|\| explicitLiveLookupRequested/);
});
