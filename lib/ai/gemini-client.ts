import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

// Reuse SDK clients across warm serverless invocations to avoid repeated setup.
// Keys are never exposed and the cache is process-local, not shared between users.
const clients = new Map<string, GoogleGenAI>();

/** Resolve the server-side Gemini credential without ever logging its value. */
export function getGeminiApiKey(): string | null {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ];
  const apiKey = candidates.find(value => typeof value === 'string' && value.trim())?.trim();
  if (!apiKey) {
    console.error(JSON.stringify({
      event: 'bram.gemini.api_key_missing',
      expected_environment_variables: ['GEMINI_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'GOOGLE_API_KEY'],
      runtime: process.env.NODE_ENV || 'unknown',
    }));
    return null;
  }
  return apiKey;
}

export function getGeminiClient(apiKey: string, timeout = 30_000) {
  const cacheKey = `${createHash('sha256').update(apiKey).digest('hex')}:${timeout}`;
  const existing = clients.get(cacheKey);
  if (existing) return existing;
  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout } });
  clients.set(cacheKey, client);
  if (clients.size > 4) clients.delete(clients.keys().next().value as string);
  return client;
}
