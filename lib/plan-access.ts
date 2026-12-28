import { adminSupabase } from '@/lib/auth';
import { getPlan, type PlanKey, type PlanDefinition } from '@/lib/pricing';
export { getPlanMonthlyUsageWindow } from '@/lib/pricing';

type EffectiveUserPlan = PlanDefinition & { owner: boolean; subscription: any | null; teamSeat?: boolean; teamOwnerUserId?: string; entitlementOverride?: any };

export async function getEffectiveUserPlan(userId: string, isOwner = false, includeTeamSeat = true): Promise<EffectiveUserPlan> {
  if (isOwner) {
    return {
      ...getPlan('unlimited'),
      owner: true,
      subscription: null,
      limits: {
        maxProjects: 2_147_483_647,
        monthlyBuilds: 2_147_483_647,
        monthlyImageCredits: Number.MAX_SAFE_INTEGER,
        monthlyMessages: Number.MAX_SAFE_INTEGER,
        dailyMessages: Number.MAX_SAFE_INTEGER,
        seats: Number.MAX_SAFE_INTEGER,
      },
    };
  }
  const db = adminSupabase();
  // Owner-granted overrides are separate from paid subscriptions. The newest
  // unrevoked, currently effective override takes precedence without creating
  // or mutating a payment/subscription record.
  const now = new Date().toISOString();
  const { data: override } = await db.from('owner_plan_entitlement_overrides')
    .select('id,plan_key,starts_at,expires_at,reason,assigned_by')
    .eq('user_id', userId)
    .is('revoked_at', null)
    .lte('starts_at', now)
    .or(`expires_at.is.null,expires_at.gt.${now}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (override) {
    const key = String(override.plan_key || 'free').toLowerCase();
    const planKey = (key in { free:1, standard:1, pro:1, unlimited:1, business:1, team:1 } ? key : 'free') as PlanKey;
    return { ...getPlan(planKey), owner: false, subscription: null, entitlementOverride: override };
  }
  const { data } = await db.from('subscriptions')
    .select('plan,billing_period,status,current_period_start,current_period_end,ends_at')
    .eq('user_id', userId)
    .eq('status', 'active')
    .or('starts_at.is.null,starts_at.lte.' + now)
    .or('current_period_start.is.null,current_period_start.lte.' + now)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const periodEnd = data?.current_period_end || data?.ends_at;
  const periodStart = data?.current_period_start;
  const nowDate = new Date();
  const active = Boolean(data && (!periodStart || new Date(periodStart) <= nowDate) && (!periodEnd || new Date(periodEnd) > nowDate));
  if (active) {
    const key = String(data?.plan || 'free').toLowerCase();
    const planKey = (key in { free:1, standard:1, pro:1, unlimited:1, business:1, team:1 } ? key : 'free') as PlanKey;
    return { ...getPlan(planKey), owner: false, subscription: data };
  }

  if (!includeTeamSeat) return { ...getPlan('free'), owner: false, subscription: null };

  // Team seats inherit the organization owner's active Team subscription.
  // The membership row is the authorization boundary; no email-domain matching
  // or unverified invitation data can grant paid entitlements.
  const { data: memberships } = await db.from('organization_members')
    .select('organization_id,organizations!inner(owner_user_id)')
    .eq('user_id', userId);
  const ownerIds = [...new Set((memberships || [])
    .map((row: any) => row.organizations?.owner_user_id)
    .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0))];
  if (ownerIds.length) {
    const ownerPlans = await Promise.all(ownerIds.map(id => getEffectiveUserPlan(id, false, false)));
    const teamOwnerPlanIndex = ownerPlans.findIndex(plan => plan.key === 'team');
    const teamOwnerUserId = teamOwnerPlanIndex >= 0 ? ownerIds[teamOwnerPlanIndex] : undefined;
    if (teamOwnerPlanIndex >= 0 && teamOwnerUserId) {
      const teamOwnerPlan = ownerPlans[teamOwnerPlanIndex];
      return { ...getPlan('team'), owner: false, subscription: teamOwnerPlan.subscription, teamSeat: true, teamOwnerUserId };
    }
  }

  return { ...getPlan('free'), owner: false, subscription: null };
}


export function planAllows(plan: ReturnType<typeof getPlan>, feature: string) {
  return plan.features.includes(feature) || plan.features.includes('advanced-coding') && feature === 'coding';
}

/** Mobile and game plans remain disabled until an operator explicitly opts higher tiers in. */
export function planAllowsCloudProject(
  plan: Awaited<ReturnType<typeof getEffectiveUserPlan>>,
  projectType: 'mobile_app' | 'game',
  isOwner = false,
) {
  if (isOwner) return true;
  if (plan.key === 'standard' || plan.key === 'free') return false;
  const variable = projectType === 'mobile_app' ? 'LEONARDX_MOBILE_APP_PLANS' : 'LEONARDX_GAME_PLANS';
  const configuredPlans = new Set((process.env[variable] || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean));
  const publicKey = plan.key === 'unlimited' ? 'business' : plan.key;
  return configuredPlans.has(publicKey);
}
