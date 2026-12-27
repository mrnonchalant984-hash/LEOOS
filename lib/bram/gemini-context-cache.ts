import { createHash } from 'node:crypto';

type CacheRecord = { name: string; expiresAt: number };
const cache = new Map<string, CacheRecord>();
const MIN_CACHE_CHARS = 12000;
const TTL_SECONDS = 3600;

function supportsExplicitCache(model: string) {
  return /^(?:gemini-3\.8-flash|gemini-3\.5-flash-lite|gemini-2\.5-(?:flash|pro))$/i.test(model);
}

/** Cache stable system/specialist instructions only; per-user and project context stays request-scoped. */
export async function getGeminiSystemCache(model: string, systemInstruction: string) {
  if (!systemInstruction || systemInstruction.length < MIN_CACHE_CHARS || !supportsExplicitCache(model)) return null;
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) return null;
  const fingerprint = createHash('sha256').update(model).update(':').update(systemInstruction).digest('hex');
  const current = cache.get(fingerprint);
  if (current && current.expiresAt > Date.now() + 60000) return current.name;
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/cachedContents?key=' + encodeURIComponent(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'models/' + model,
        systemInstruction: { parts: [{ text: systemInstruction }] },
        ttl: TTL_SECONDS + 's',
        displayName: 'bram-system-' + fingerprint.slice(0, 16),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const payload = await response.json() as { name?: string; expireTime?: string };
    if (!payload.name) return null;
    const expiresAt = payload.expireTime ? Date.parse(payload.expireTime) : Date.now() + TTL_SECONDS * 1000;
    cache.set(fingerprint, { name: payload.name, expiresAt });
    if (cache.size > 100) cache.delete(cache.keys().next().value as string);
    return payload.name;
  } catch {
    return null;
  }
}

export async function getGeminiSystemInstructionConfig(model: string, systemInstruction: string) {
  if (!systemInstruction) return {};
  const cachedContent = await getGeminiSystemCache(model, systemInstruction);
  return cachedContent ? { cachedContent } : { systemInstruction };
}
