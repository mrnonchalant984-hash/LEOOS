import { createHash } from 'node:crypto';

export type WebSearchResult = { title: string; url: string; content: string };
export type WebExtractResult = { title: string; url: string; content: string };

export class WebSearchError extends Error {
  readonly status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.name = 'WebSearchError';
    this.status = status;
  }
}

const tavilyCache = new Map<string, { expiresAt: number; value: unknown }>();
const TAVILY_CACHE_TTL_MS = 45_000;

function tavilyKey() {
  const key = process.env.TAVILY_API_KEY?.trim();
  if (!key) throw new WebSearchError('Web Research is not configured. Add TAVILY_API_KEY to the server environment.', 503);
  return key;
}

async function tavilyPost(endpoint: 'search' | 'extract', body: Record<string, unknown>) {
  const apiKey = tavilyKey();
  const cacheKey = createHash('sha256').update(endpoint).update(JSON.stringify(body)).digest('hex');
  const cached = tavilyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) tavilyCache.delete(cacheKey);
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`https://api.tavily.com/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...body, api_key: apiKey }),
        signal: AbortSignal.timeout(endpoint === 'extract' ? 18_000 : 12_000),
        cache: 'no-store',
      });
      if (response.status === 429) throw new WebSearchError('Tavily rate limit or monthly allowance reached. No paid fallback was used.', 429);
      if (response.status === 401 || response.status === 403) throw new WebSearchError('Tavily rejected the configured server credential. Check TAVILY_API_KEY.', 503);
      if (!response.ok) {
        if (response.status >= 500 && attempt === 0) continue;
        throw new WebSearchError(`Tavily ${endpoint} returned HTTP ${response.status}.`, 502);
      }
      let payload: unknown;
      try { payload = await response.json() as unknown; }
      catch { throw new WebSearchError('Tavily returned an invalid response.', 502); }
      if (tavilyCache.size >= 100) {
        const oldest = tavilyCache.keys().next().value;
        if (oldest) tavilyCache.delete(oldest);
      }
      tavilyCache.set(cacheKey, { expiresAt: Date.now() + TAVILY_CACHE_TTL_MS, value: payload });
      return payload;
    } catch (error) {
      if (error instanceof WebSearchError) throw error;
      lastError = error;
      if (attempt === 0) continue;
    }
  }
  console.warn('Tavily request failed', { endpoint, reason: lastError instanceof Error ? lastError.name : 'unknown' });
  throw new WebSearchError('Tavily could not be reached before the request timed out. Retry shortly.', 502);
}

/** Search the public web through the configured Tavily account. No paid fallback is attempted. */
export async function searchWeb(query: string): Promise<WebSearchResult[]> {
  if (!query.trim()) return [];
  const payload = await tavilyPost('search', {
    query: query.slice(0, 4000),
    search_depth: 'advanced',
    topic: /news|headline|breaking|today|latest|recent|current|world events?|current affairs|politic|election|conflict|war updates?|crisis|who won|202[5-9]/i.test(query) ? 'news' : 'general',
    max_results: 8,
    include_answer: false,
    include_raw_content: false,
  });
  const results = payload && typeof payload === 'object' && Array.isArray((payload as { results?: unknown }).results)
    ? (payload as { results: unknown[] }).results : [];
  return results.flatMap((item): WebSearchResult[] => {
    if (!item || typeof item !== 'object') return [];
    const value = item as { title?: unknown; url?: unknown; content?: unknown };
    if (typeof value.url !== 'string' || typeof value.content !== 'string') return [];
    try {
      const url = new URL(value.url);
      if (!['http:', 'https:'].includes(url.protocol)) return [];
      return [{ title: typeof value.title === 'string' && value.title.trim() ? value.title.trim().slice(0, 300) : url.hostname, url: url.toString(), content: value.content.trim().slice(0, 4500) }];
    } catch { return []; }
  }).filter((item, index, all) => all.findIndex(other => other.url === item.url) === index).slice(0, 8);
}

/** Extract readable content from validated public URLs using Tavily Extract. */
export async function extractWeb(urls: string[]): Promise<WebExtractResult[]> {
  const safeUrls = [...new Set(urls)].slice(0, 5);
  if (!safeUrls.length) return [];
  const payload = await tavilyPost('extract', {
    urls: safeUrls,
    extract_depth: 'advanced',
    format: 'markdown',
    include_images: false,
  });
  const results = payload && typeof payload === 'object' && Array.isArray((payload as { results?: unknown }).results)
    ? (payload as { results: unknown[] }).results : [];
  return results.flatMap((item): WebExtractResult[] => {
    if (!item || typeof item !== 'object') return [];
    const value = item as { url?: unknown; raw_content?: unknown; content?: unknown; title?: unknown };
    if (typeof value.url !== 'string') return [];
    const content = typeof value.raw_content === 'string' ? value.raw_content : typeof value.content === 'string' ? value.content : '';
    if (!content.trim()) return [];
    try {
      const url = new URL(value.url);
      if (!['http:', 'https:'].includes(url.protocol) || !safeUrls.includes(url.toString())) return [];
      return [{ title: typeof value.title === 'string' && value.title.trim() ? value.title.trim().slice(0, 300) : url.hostname, url: url.toString(), content: content.trim().slice(0, 12_000) }];
    } catch { return []; }
  }).filter((item, index, all) => all.findIndex(other => other.url === item.url) === index);
}
