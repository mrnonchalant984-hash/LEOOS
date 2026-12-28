import { adminSupabase, isPlatformOwner } from "./auth";
import { getEffectiveUserPlan, getPlanMonthlyUsageWindow, planAllows } from "./plan-access";
export const CREDIT_COST: Record<string, number> = {
  image_generation: 1,
  code_generation: 1,
  background_removal: 1,
  website_deployment: 3,
};
export async function accountAccess(userId: string, feature: string) {
  const db = adminSupabase();
  const { data: profile } = await db
    .from("profiles")
    .select("role,email")
    .eq("id", userId)
    .single();
  if (isPlatformOwner(profile)) return { allowed: true, owner: true, credits: null };
  const plan = await getEffectiveUserPlan(userId);
  const planFeature = feature.replaceAll("_", "-");
  const entitled = planAllows(plan, planFeature);
  const monthlyAllowance =
    feature === "image_generation" ? plan.limits.monthlyImageCredits : 0;
  const cost = CREDIT_COST[feature] || 1;
  const { data: credit } = await db
    .from("credits")
    .select("credits_remaining,last_reset")
    .eq("user_id", userId)
    .eq("feature", feature)
    .maybeSingle();
  const allowanceWindow = getPlanMonthlyUsageWindow(plan.subscription);
  const allowanceWindowStart = new Date(allowanceWindow.startAt);
  const creditRefreshDue = monthlyAllowance > 0 && (!credit || !credit.last_reset || new Date(credit.last_reset) < allowanceWindowStart);
  const storedCredits = credit?.credits_remaining || 0;
  const credits = monthlyAllowance > 0
    ? creditRefreshDue ? monthlyAllowance : Math.min(storedCredits, monthlyAllowance)
    : storedCredits;
  return {
    allowed: (entitled || monthlyAllowance > 0) && credits >= cost,
    owner: false,
    credits,
    plan: plan.key,
    entitled: entitled || monthlyAllowance > 0,
    monthlyAllowance,
    monthlyAllowanceWindowStart: allowanceWindow.startAt,
  };
}
export async function consumeCredit(userId: string, feature: string) {
  const db = adminSupabase();
  const a = await accountAccess(userId, feature);
  if (a.owner) {
    await db
      .from("ai_usage")
      .insert({
        user_id: userId,
        feature,
        model: null,
        prompt_tokens: 0,
        completion_tokens: 0,
        total_tokens: 0,
        credits_used: 0,
        metadata: { source: "owner_usage" },
      });
    return a;
  }
  if (!a.allowed)
    throw new Error("No credits left or an active plan is required.");
  const cost = CREDIT_COST[feature] || 1;
  const { data, error } = await db.rpc("consume_user_credit", {
    p_user_id: userId,
    p_feature: feature,
    p_cost: cost,
    p_free_monthly_allowance: a.monthlyAllowance,
    p_usage_window_start: a.monthlyAllowanceWindowStart,
    p_entitled: a.entitled,
  });
  if (error) {
    console.error("Feature credit consumption RPC failed", { feature, code: error.code });
    throw new Error("Credit service is temporarily unavailable. Please try again shortly.");
  }
  const result = data as {
    consumed?: unknown;
    monthly_limit_reached?: unknown;
    not_entitled?: unknown;
    remaining?: unknown;
  } | null;
  if (result?.monthly_limit_reached === true) {
    const message = feature === "image_generation"
      ? "You've used your 1 monthly image credit. Upgrade your plan to generate more images: [View plans](/pricing)."
      : "You've reached your monthly allowance for this feature.";
    throw Object.assign(new Error(message), { code: "MONTHLY_LIMIT_REACHED", statusCode: 402 });
  }
  if (result?.consumed !== true) {
    if (result?.not_entitled === true) throw new Error("This feature is not included in the current plan.");
    throw new Error("No credits left or an active plan is required.");
  }
  const remaining = Number(result.remaining);
  if (!Number.isSafeInteger(remaining) || remaining < 0) {
    console.error("Feature credit consumption returned an invalid result", { feature });
    throw new Error("Credit service is temporarily unavailable. Please try again shortly.");
  }
  return { remaining, consumed: true };
}
