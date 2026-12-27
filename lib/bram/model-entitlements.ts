import type { PlanKey } from '@/lib/pricing';

export type BramModelId = 'auto' | 'bram_lite' | 'bram_fast' | 'bram_pro';
export type BramModelAccess = 'included' | 'daily-preview' | 'monthly-preview' | 'locked';

export const BRAM_MODEL_PLAN_ENTITLEMENTS: Record<string, Record<BramModelId, { access: BramModelAccess; limit?: number; requiredPlan?: string }>> = {
  free: {
    auto: { access: 'included' },
    bram_lite: { access: 'included', limit: 100 },
    bram_fast: { access: 'daily-preview', limit: 10 },
    bram_pro: { access: 'locked', requiredPlan: 'standard' },
  },
  standard: {
    auto: { access: 'included' },
    bram_lite: { access: 'included' },
    bram_fast: { access: 'included' },
    bram_pro: { access: 'monthly-preview', limit: 15 },
  },
  pro: { auto: { access: 'included' }, bram_lite: { access: 'included' }, bram_fast: { access: 'included' }, bram_pro: { access: 'included' } },
  business: { auto: { access: 'included' }, bram_lite: { access: 'included' }, bram_fast: { access: 'included' }, bram_pro: { access: 'included' } },
  unlimited: { auto: { access: 'included' }, bram_lite: { access: 'included' }, bram_fast: { access: 'included' }, bram_pro: { access: 'included' } },
  team: { auto: { access: 'included' }, bram_lite: { access: 'included' }, bram_fast: { access: 'included' }, bram_pro: { access: 'included' } },
};

export function normalizeBramModelId(value: unknown): BramModelId | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase().replace(/-/g, '_');
  return normalized === 'auto' || normalized === 'bram_lite' || normalized === 'bram_fast' || normalized === 'bram_pro'
    ? normalized
    : null;
}

export function getBramModelEntitlement(plan: PlanKey | string, model: BramModelId, privileged = false) {
  if (privileged) return { access: 'included' as const };
  const key = plan.toLowerCase() === 'business' ? 'business' : plan.toLowerCase();
  return BRAM_MODEL_PLAN_ENTITLEMENTS[key]?.[model] || BRAM_MODEL_PLAN_ENTITLEMENTS.free[model];
}
