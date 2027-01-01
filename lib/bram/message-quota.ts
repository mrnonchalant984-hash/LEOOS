import { adminSupabase } from '@/lib/auth';
import { getPlanMonthlyUsageWindow } from '@/lib/pricing';

type QuotaPlan = { key: string; subscription?: { current_period_start?: string | null } | null; teamOwnerUserId?: string };

const PLAN_LIMITS: Record<string, number> = {
  free: 10,
  standard: 500,
  pro: 1500,
  business: 5000,
  unlimited: 5000,
  team: 3000,
};

function publicPlanKey(key: string) {
  return key === 'unlimited' ? 'business' : key;
}

export function isBramQuotaFounder(profile: { role?: unknown } | null | undefined, email?: string | null, userId?: string | null) {
  return email?.trim().toLowerCase() === 'leonardudoh5@gmail.com' || profile?.role === 'founder' || Boolean(userId && (userId === process.env.OWNER_USER_ID || userId === 'a17c9907-6fca-4ab6-9536-c10cff2159bd'));
}

export function getBramMessageQuotaSpec(plan: QuotaPlan, now = new Date()) {
  const planKey = publicPlanKey(plan.key);
  const limit = PLAN_LIMITS[planKey];
  if (!limit) throw new Error('Unsupported Braverton plan for Bram message quota.');
  if (planKey === 'free') {
    // WAT is UTC+1 year-round. Align Free daily usage to midnight in Nigeria.
    const watNow = new Date(now.getTime() + 60 * 60 * 1000);
    const windowStart = new Date(Date.UTC(watNow.getUTCFullYear(), watNow.getUTCMonth(), watNow.getUTCDate()) - 60 * 60 * 1000);
    const windowEnd = new Date(windowStart.getTime() + 24 * 60 * 60 * 1000);
    return { plan: planKey, limit, resetWindow: 'daily' as const, windowStart, windowEnd, quotaUserId: plan.teamOwnerUserId || '' };
  }
  const window = getPlanMonthlyUsageWindow(plan.subscription, now);
  return { plan: planKey, limit, resetWindow: 'monthly' as const, windowStart: window.start, windowEnd: window.end, quotaUserId: plan.teamOwnerUserId || '' };
}

export async function reserveBramMessageQuota(userId: string, plan: QuotaPlan) {
  const spec = getBramMessageQuotaSpec(plan);
  const quotaUserId = plan.teamOwnerUserId || userId;
  const { data, error } = await adminSupabase().rpc('consume_bram_message_quota', {
    p_user_id: quotaUserId,
    p_plan: spec.plan,
    p_window_start: spec.windowStart.toISOString(),
    p_window_end: spec.windowEnd.toISOString(),
  });
  if (error) {
    console.error('[bram-quota] quota reservation failed', { code: error.code || 'unknown' });
    throw new Error('Bram message allowance could not be verified. Please try again shortly.');
  }
  const result = typeof data === 'string' ? JSON.parse(data) : data;
  if (!result || typeof result !== 'object' || typeof result.allowed !== 'boolean') {
    throw new Error('Bram message allowance returned an invalid result.');
  }
  return {
    allowed: result.allowed as boolean,
    plan: spec.plan,
    limit: Number(result.limit ?? spec.limit),
    used: Number(result.used ?? 0),
    resetWindow: spec.resetWindow,
    resetsAt: typeof result.resetsAt === 'string' ? result.resetsAt : spec.windowEnd.toISOString(),
    recommendedUpgrade: typeof result.recommendedUpgrade === 'string' ? result.recommendedUpgrade : null,
    reservation: result.allowed ? { userId: quotaUserId, windowStart: spec.windowStart.toISOString() } : null,
  };
}

export async function releaseBramMessageQuota(reservation: { userId: string; windowStart: string } | null | undefined) {
  if (!reservation?.userId || !reservation.windowStart) return false;
  const { data, error } = await adminSupabase().rpc('release_bram_message_quota', {
    p_user_id: reservation.userId,
    p_window_start: reservation.windowStart,
  });
  if (error) {
    console.error('[bram-quota] reservation release failed', { code: error.code || 'unknown' });
    return false;
  }
  return data === true;
}

export async function getBramMessageQuotaStatus(userId: string, plan: QuotaPlan, bypass = false) {
  const spec = getBramMessageQuotaSpec(plan);
  const quotaUserId = plan.teamOwnerUserId || userId;
  if (bypass) return { plan: spec.plan, limit: spec.limit, used: 0, resetWindow: spec.resetWindow, resetsAt: spec.windowEnd.toISOString(), recommendedUpgrade: null, reached: false, bypass: true };
  const { data, error } = await adminSupabase().from('bram_message_quota_usage')
    .select('used')
    .eq('user_id', quotaUserId)
    .eq('window_start', spec.windowStart.toISOString())
    .maybeSingle();
  if (error) throw new Error('Bram message allowance could not be loaded.');
  const used = Number(data?.used || 0);
  return {
    plan: spec.plan,
    limit: spec.limit,
    used,
    resetWindow: spec.resetWindow,
    resetsAt: spec.windowEnd.toISOString(),
    recommendedUpgrade: spec.plan === 'free' ? 'standard' : spec.plan === 'standard' ? 'pro' : spec.plan === 'pro' ? 'business' : spec.plan === 'business' ? 'team' : null,
    reached: used >= spec.limit,
    bypass: false,
  };
}
