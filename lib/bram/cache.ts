import { createHash } from 'node:crypto';
import { adminSupabase } from '@/lib/auth';
function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableSerialize).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.entries(value as Record<string, unknown>).sort(([a],[b]) => a.localeCompare(b)).map(([key,item]) => JSON.stringify(key) + ':' + stableSerialize(item)).join(',') + '}';
  return JSON.stringify(value) ?? 'null';
}
export function bramCacheKey(scope: string, input: unknown) {
  return createHash('sha256').update(scope).update(':').update(stableSerialize(input)).digest('hex');
}
async function getCache<T>(key: string, scope: 'read' | 'tool', projectId?: string | null, revision?: number | null): Promise<{ value: T; hit: true } | { value: null; hit: false }> {
  const { data, error } = await adminSupabase().from('bram_cache_entries').select('payload,project_revision')
    .eq('cache_key', key).eq('scope', scope).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error || !data) return { value: null, hit: false };
  if (projectId && Number(data.project_revision) !== Number(revision)) return { value: null, hit: false };
  return { value: data.payload as T, hit: true };
}
async function setCache(key: string, value: unknown, scope: 'read' | 'tool', options: { projectId?: string | null; revision?: number | null; ttlSeconds?: number } = {}) {
  const ttl = Math.max(10, Math.min(scope === 'tool' ? 180 : 3600, options.ttlSeconds || 300));
  await adminSupabase().from('bram_cache_entries').upsert({
    cache_key: key, scope, project_id: options.projectId || null, project_revision: options.revision ?? null,
    payload: value, expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
  }, { onConflict: 'cache_key' });
}
export const getBramReadCache = <T>(key: string, projectId?: string | null, revision?: number | null) => getCache<T>(key,'read',projectId,revision);
export const setBramReadCache = (key: string,value: unknown,options: {projectId?:string|null;revision?:number|null;ttlSeconds?:number}={}) => setCache(key,value,'read',options);
export const getBramToolCache = <T>(key: string,projectId?:string|null,revision?:number|null) => getCache<T>(key,'tool',projectId,revision);
export const setBramToolCache = (key: string,value: unknown,options: {projectId?:string|null;revision?:number|null;ttlSeconds?:number}={}) => setCache(key,value,'tool',options);
export async function invalidateBramProjectCaches(projectId: string) {
  await adminSupabase().from('bram_cache_entries').delete().eq('project_id', projectId);
}
