import { createHash } from 'node:crypto';
import { adminSupabase } from '@/lib/auth';

export function bramCacheKey(scope: string, input: unknown) {
  return createHash('sha256').update(scope).update(':').update(JSON.stringify(input)).digest('hex');
}

export async function getBramReadCache<T>(key: string, projectId?: string | null, revision?: number | null): Promise<{ value: T; hit: true } | { value: null; hit: false }> {
  const { data, error } = await adminSupabase().from('bram_cache_entries')
    .select('payload,project_revision')
    .eq('cache_key', key).eq('scope', 'read')
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error || !data) return { value: null, hit: false };
  if (projectId && Number(data.project_revision) !== Number(revision)) return { value: null, hit: false };
  return { value: data.payload as T, hit: true };
}

export async function setBramReadCache(key: string, value: unknown, options: { projectId?: string | null; revision?: number | null; ttlSeconds?: number } = {}) {
  const ttl = Math.max(30, Math.min(3600, options.ttlSeconds || 300));
  await adminSupabase().from('bram_cache_entries').upsert({
    cache_key: key, scope: 'read', project_id: options.projectId || null,
    project_revision: options.revision ?? null, payload: value,
    expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
  }, { onConflict: 'cache_key' });
}

export async function invalidateBramProjectCaches(projectId: string) {
  await adminSupabase().from('bram_cache_entries').delete().eq('project_id', projectId);
}
