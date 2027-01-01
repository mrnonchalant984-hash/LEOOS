export type BramFileBatchPlan = 'free' | 'standard' | 'pro' | 'team' | 'business' | 'unlimited';

const FILE_BATCH_LIMITS: Record<BramFileBatchPlan, number> = {
  free: 5,
  standard: 10,
  pro: 20,
  team: 25,
  business: 30,
  unlimited: 30,
};

/** Founder accounts retain the platform's existing 250-file hard ceiling. */
export function getBramFileBatchLimit(plan: string, founder = false): number {
  if (founder) return 250;
  const normalized = plan.trim().toLowerCase();
  if (normalized === 'unlimited') return FILE_BATCH_LIMITS.unlimited;
  if (normalized in FILE_BATCH_LIMITS) return FILE_BATCH_LIMITS[normalized as BramFileBatchPlan];
  return FILE_BATCH_LIMITS.free;
}
