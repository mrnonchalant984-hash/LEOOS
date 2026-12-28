export type BillingPeriod = 'monthly' | 'quarterly' | 'yearly';
export type PublicPaidPlanKey = 'standard' | 'pro' | 'business' | 'team';
export type PlanKey = 'free' | 'standard' | 'pro' | 'unlimited' | 'business' | 'team';
export type PaidPlanKey = 'standard' | 'pro' | 'unlimited' | 'team';
export type ProjectType = 'website' | 'web_app' | 'saas' | 'mobile_app' | 'game';
export const PUBLIC_PAID_PLAN_KEYS = ['standard', 'pro', 'business', 'team'] as const satisfies readonly PublicPaidPlanKey[];
export const BILLING_PERIODS = ['monthly', 'quarterly', 'yearly'] as const satisfies readonly BillingPeriod[];
export const PLAN_CURRENCY = 'NGN' as const;
export const FREE_HOSTING_TRIAL_DAYS = 90;
export const HOSTING_RENEWAL_PRICE_NGN = 5_000;
export const HOSTING_RENEWAL_PRICE_KOBO = HOSTING_RENEWAL_PRICE_NGN * 100;
export type PlanDefinition = {
  key: PlanKey;
  monthlyPriceNgn?: number;
  studentDiscountPercent?: number;
  name: string;
  description: string;
  features: string[];
  projectTypes: ProjectType[];
  limits: { maxProjects: number; monthlyBuilds: number; monthlyImageCredits: number; monthlyMessages: number; dailyMessages: number; seats: number };
};

export const planConfig: Record<PaidPlanKey, PlanDefinition> = {
  standard: {
    key: 'standard', monthlyPriceNgn: 12_500, studentDiscountPercent: 40, name: 'STANDARD', description: 'For individuals building websites, web apps and SaaS products.',
    features: ['chat', 'file-review', 'image-generation', 'code-review', 'website-builder', 'web-app-builder', 'saas-builder'],
    projectTypes: ['website', 'web_app', 'saas'], limits: { maxProjects: 5, monthlyBuilds: 10, monthlyImageCredits: 30, monthlyMessages: 500, dailyMessages: 100, seats: 1 },
  },
  pro: {
    key: 'pro', monthlyPriceNgn: 31_500, studentDiscountPercent: 40, name: 'PRO', description: 'Advanced web product development with higher project and build capacity.',
    features: ['chat', 'file-review', 'image-generation', 'code-review', 'agent-access', 'website-builder', 'web-app-builder', 'saas-builder', 'voice', 'white-label-hosting'],
    projectTypes: ['website', 'web_app', 'saas'], limits: { maxProjects: 10, monthlyBuilds: 30, monthlyImageCredits: 100, monthlyMessages: 1_500, dailyMessages: 200, seats: 1 },
  },
  unlimited: {
    key: 'unlimited', monthlyPriceNgn: 63_000, name: 'BUSINESS', description: 'For heavy solo builders and growing products.',
    features: ['chat', 'file-review', 'image-generation', 'code-review', 'agent-access', 'website-builder', 'web-app-builder', 'saas-builder', 'voice', 'white-label-hosting'],
    projectTypes: ['website', 'web_app', 'saas'], limits: { maxProjects: 25, monthlyBuilds: 100, monthlyImageCredits: 500, monthlyMessages: 5_000, dailyMessages: 500, seats: 1 },
  },
  team: {
    key: 'team', monthlyPriceNgn: 49_000, name: 'TEAM', description: 'Shared team projects for up to five seats, with role-based access.',
    features: ['chat', 'file-review', 'image-generation', 'code-review', 'agent-access', 'website-builder', 'web-app-builder', 'saas-builder', 'voice', 'team-projects', 'team-roles', 'white-label-hosting'],
    projectTypes: ['website', 'web_app', 'saas'], limits: { maxProjects: 10, monthlyBuilds: 50, monthlyImageCredits: 100, monthlyMessages: 3_000, dailyMessages: 50, seats: 5 },
  },
};

// A zero daily message limit means no separate daily cap; monthly allowances still apply.
export const freePlan: PlanDefinition = {
  key: 'free', name: 'FREE', description: '100 Bram AI messages, three projects and three successful builds each month.',
  features: ['chat', 'image-generation', 'website-builder'], projectTypes: ['website'],
  limits: { maxProjects: 3, monthlyBuilds: 3, monthlyImageCredits: 1, monthlyMessages: 100, dailyMessages: 0, seats: 1 },
};

export function getPlan(key: string): PlanDefinition {
  const normalized = key.toLowerCase();
  if (normalized === 'free') return freePlan;
  if (normalized === 'business') return planConfig.unlimited;
  return normalized in planConfig ? planConfig[normalized as PaidPlanKey] : freePlan;
}

/** Prices are integer NGN amounts; the persisted `unlimited` plan ID is retained as Business. */
export const planPricingNgn: Record<PublicPaidPlanKey, number> = {
  standard: planConfig.standard.monthlyPriceNgn!,
  pro: planConfig.pro.monthlyPriceNgn!,
  business: planConfig.unlimited.monthlyPriceNgn!,
  team: planConfig.team.monthlyPriceNgn!,
};

export const billingIntervalMonths: Record<BillingPeriod, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

/** Prepaid totals are derived from the monthly catalog so price changes stay
 * consistent across checkout, the public page, and agent price lookups.
 * Quarterly billing includes an exact 5% discount; yearly
 * billing charges 10 months for 12 months of access. */
export const planPeriodPricingNgn: Record<PublicPaidPlanKey, Record<BillingPeriod, number>> =
  Object.fromEntries(PUBLIC_PAID_PLAN_KEYS.map((key) => {
    const monthly = planPricingNgn[key];
    return [key, {
      monthly,
      quarterly: Math.round(monthly * 3 * 0.95),
      yearly: monthly * 10,
    }];
  })) as Record<PublicPaidPlanKey, Record<BillingPeriod, number>>;

export const publicPlanToInternal: Record<PublicPaidPlanKey, PaidPlanKey> = {
  standard: 'standard',
  pro: 'pro',
  business: 'unlimited',
  team: 'team',
};

export function resolvePaidPlan(input: string): PaidPlanKey | null {
  if (input === 'business') return 'unlimited';
  if (input === 'team') return 'team';
  return input === 'standard' || input === 'pro' || input === 'unlimited' ? input : null;
}

export function getPublicPlanKey(plan: PaidPlanKey): PublicPaidPlanKey {
  return plan === 'unlimited' ? 'business' : plan;
}

export function getPlanDisplayName(key: string): string {
  return getPlan(key).name;
}

export function getPlanPriceNgn(plan: PaidPlanKey | PublicPaidPlanKey, period: BillingPeriod): number {
  const internalPlan = resolvePaidPlan(plan);
  if (!internalPlan) throw new Error('Unsupported paid plan.');
  return planPeriodPricingNgn[getPublicPlanKey(internalPlan)][period];
}

/** Paystack accepts NGN amounts in kobo. Keep this conversion integer-only. */
export function getPlanPrice(plan: PaidPlanKey | PublicPaidPlanKey, period: BillingPeriod): number {
  return getPlanPriceNgn(plan, period) * 100;
}

export function formatNairaKobo(amountKobo: number): string {
  if (!Number.isSafeInteger(amountKobo) || amountKobo < 0) return 'Price unavailable';
  const naira = Math.floor(amountKobo / 100);
  const kobo = amountKobo % 100;
  const whole = naira.toLocaleString('en-NG');
  return `₦${whole}${kobo ? `.${String(kobo).padStart(2, '0')}` : ''}`;
}



/** Subscription-anniversary monthly quota window; Free uses the UTC calendar month. */
export function getPlanMonthlyUsageWindow(subscription: { current_period_start?: string | null } | null | undefined, now = new Date()) {
  const anchorValue = subscription?.current_period_start;
  if (!anchorValue) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return { key: start.toISOString().slice(0, 10), start, end, startAt: start.toISOString(), endAt: end.toISOString(), ttlSeconds: Math.max(60, Math.ceil((end.getTime() - now.getTime()) / 1000)) };
  }
  const anchor = new Date(anchorValue);
  if (!Number.isFinite(anchor.getTime())) return getPlanMonthlyUsageWindow(null, now);
  const addMonths = (offset: number) => {
    const month = anchor.getUTCMonth() + offset;
    const year = anchor.getUTCFullYear() + Math.floor(month / 12);
    const targetMonth = ((month % 12) + 12) % 12;
    const days = new Date(Date.UTC(year, targetMonth + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, targetMonth, Math.min(anchor.getUTCDate(), days), anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), anchor.getUTCMilliseconds()));
  };
  let offset = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + now.getUTCMonth() - anchor.getUTCMonth();
  let start = addMonths(offset);
  if (start > now) { offset -= 1; start = addMonths(offset); }
  const end = addMonths(offset + 1);
  return { key: start.toISOString().slice(0, 10), start, end, startAt: start.toISOString(), endAt: end.toISOString(), ttlSeconds: Math.max(60, Math.ceil((end.getTime() - now.getTime()) / 1000)) };
}
