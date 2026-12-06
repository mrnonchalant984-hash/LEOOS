import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

// Reuse SDK clients across warm serverless invocations to avoid repeated setup.
// Keys are never exposed and the cache is process-local, not shared between users.
const clients = new Map<string, GoogleGenAI>();
export function getGeminiClient(apiKey: string, timeout = 30_000) {
  const cacheKey = `${createHash('sha256').update(apiKey).digest('hex')}:${timeout}`;
  const existing = clients.get(cacheKey);
  if (existing) return existing;
  const client = new GoogleGenAI({ apiKey, httpOptions: { timeout } });
  clients.set(cacheKey, client);
  if (clients.size > 4) clients.delete(clients.keys().next().value as string);
  return client;
}
