import test from 'node:test';
import assert from 'node:assert/strict';
import { extractWeb, searchWeb, WebSearchError } from '../lib/ai/web-search.ts';

test('web search requires an explicitly configured provider key', async () => {
  const previous = process.env.TAVILY_API_KEY;
  try {
    delete process.env.TAVILY_API_KEY;
    await assert.rejects(searchWeb('test query'), error =>
      error instanceof WebSearchError && error.status === 503 && /TAVILY_API_KEY/.test(error.message));
  } finally {
    if (previous === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previous;
  }
});

test('web search sends credentials in the request body and returns validated unique sources', async () => {
  const previousKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  try {
    process.env.TAVILY_API_KEY = 'test-secret';
    let capturedUrl = '';
    let capturedBody = {};
    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return Response.json({ results: [
        { title: 'Example', url: 'https://example.com/article', content: 'Relevant evidence.' },
        { title: 'Duplicate', url: 'https://example.com/article', content: 'Duplicate result.' },
        { title: 'Unsafe', url: 'javascript:alert(1)', content: 'Ignore.' },
        { title: 'Invalid', url: 'not-a-url', content: 'Ignore.' },
      ] });
    };
    const results = await searchWeb('test query');
    assert.equal(capturedUrl, 'https://api.tavily.com/search');
    assert.equal(capturedUrl.includes('test-secret'), false);
    assert.equal(capturedBody.api_key, 'test-secret');
    assert.equal(capturedBody.search_depth, 'advanced');
    assert.equal(capturedBody.max_results, 8);
    assert.deepEqual(results, [{ title: 'Example', url: 'https://example.com/article', content: 'Relevant evidence.' }]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousKey;
  }
});

test('web search quota exhaustion fails closed without a paid fallback', async () => {
  const previousKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  try {
    process.env.TAVILY_API_KEY = 'test-secret';
    globalThis.fetch = async () => new Response('{}', { status: 429 });
    await assert.rejects(searchWeb('unique quota exhaustion query'), error =>
      error instanceof WebSearchError && error.status === 429 && /No paid fallback/.test(error.message));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousKey;
  }
});

test('Tavily Extract reads only the requested public URLs and keeps the API key server-side', async () => {
  const previousKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  try {
    process.env.TAVILY_API_KEY = 'extract-secret';
    let capturedUrl = '';
    let capturedBody = {};
    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return Response.json({ results: [
        { url: 'https://example.com/docs', raw_content: '# Docs\\nPublic API reference.' },
        { url: 'https://other.example/private', raw_content: 'Not requested.' },
        { url: 'https://example.com/empty', raw_content: ' ' },
      ] });
    };
    const results = await extractWeb(['https://example.com/docs']);
    assert.equal(capturedUrl, 'https://api.tavily.com/extract');
    assert.equal(capturedUrl.includes('extract-secret'), false);
    assert.equal(capturedBody.api_key, 'extract-secret');
    assert.deepEqual(capturedBody.urls, ['https://example.com/docs']);
    assert.equal(capturedBody.extract_depth, 'advanced');
    assert.deepEqual(results, [{ title: 'example.com', url: 'https://example.com/docs', content: '# Docs\\nPublic API reference.' }]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousKey;
  }
});

test('Tavily Extract reports rate limits without silently switching providers', async () => {
  const previousKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  try {
    process.env.TAVILY_API_KEY = 'extract-secret';
    globalThis.fetch = async () => new Response('{}', { status: 429 });
    await assert.rejects(extractWeb(['https://example.com']), error =>
      error instanceof WebSearchError && error.status === 429);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousKey;
  }
});

test('duplicate Tavily searches reuse a short-lived server-side cache entry', async () => {
  const previousKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  try {
    process.env.TAVILY_API_KEY = 'cache-secret';
    let calls = 0;
    globalThis.fetch = async () => { calls += 1; return Response.json({ results: [{ title: 'Cached', url: 'https://cache.example/page', content: 'Public evidence.' }] }); };
    const first = await searchWeb('cache duplicate request test');
    const second = await searchWeb('cache duplicate request test');
    assert.deepEqual(second, first);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousKey;
  }
});
