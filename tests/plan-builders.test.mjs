import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { getBuilderAvailability } from "../lib/builders/providers.ts";
import { FREE_HOSTING_TRIAL_DAYS, HOSTING_RENEWAL_PRICE_NGN, PLAN_CURRENCY, formatNairaKobo, freePlan, getPlan, getPlanDisplayName, getPlanPrice, getPlanPriceNgn, planConfig, resolvePaidPlan } from "../lib/pricing.ts";

test("free and paid plans expose bounded builder and image resources", () => {
  assert.deepEqual(freePlan.projectTypes, ["website"]);
  assert.equal(freePlan.limits.maxProjects, 3);
  assert.equal(freePlan.limits.monthlyBuilds, 3);
  assert.equal(freePlan.limits.monthlyImageCredits, 1);
  assert.equal(freePlan.limits.monthlyMessages, 100);
  assert.equal(freePlan.limits.dailyMessages, 0);
  assert.equal(freePlan.limits.seats, 1);
  assert.equal(planConfig.team.limits.seats, 5);
  assert.equal(planConfig.team.limits.monthlyMessages, 3_000);
  assert.equal(planConfig.team.limits.maxProjects, 10);
  assert.equal(planConfig.team.limits.monthlyBuilds, 50);
  assert.equal(planConfig.team.limits.monthlyImageCredits, 100);
  assert.equal(getPlan("team").key, "team");
  assert.equal(FREE_HOSTING_TRIAL_DAYS, 90);
  assert.equal(HOSTING_RENEWAL_PRICE_NGN, 5_000);
  assert.equal(getPlan("free").limits.monthlyBuilds, 3);
  assert.equal(planConfig.standard.limits.maxProjects, 5);
  assert.equal(planConfig.standard.limits.monthlyMessages, 500);
  assert.equal(planConfig.standard.limits.monthlyImageCredits, 30);
  assert.equal(planConfig.pro.limits.maxProjects, 10);
  assert.equal(planConfig.pro.limits.monthlyMessages, 1_500);
  assert.equal(planConfig.pro.limits.monthlyImageCredits, 100);
  assert.equal(planConfig.unlimited.limits.maxProjects, 25);
  assert.equal(planConfig.unlimited.limits.monthlyMessages, 5_000);
  assert.equal(planConfig.unlimited.limits.monthlyBuilds, 100);
  assert.equal(planConfig.unlimited.limits.monthlyImageCredits, 500);
  for (const plan of Object.values(planConfig)) {
    assert.equal(plan.projectTypes.includes("mobile_app"), false);
    assert.equal(plan.projectTypes.includes("game"), false);
  }
});

test("owner project allowance fits PostgreSQL integer plan-limit parameters", async () => {
  const source = await readFile(new URL("../lib/plan-access.ts", import.meta.url), "utf8");
  assert.match(source, /maxProjects:\s*2_147_483_647/);
  assert.doesNotMatch(source, /maxProjects:\s*Number\.MAX_SAFE_INTEGER/);
});

test("web provider requires Gemini, GitHub, and Vercel configuration", () => {
  const keys = ["GEMINI_API_KEY", "GITHUB_TOKEN", "VERCEL_TOKEN"];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    const unavailable = getBuilderAvailability("website");
    assert.equal(unavailable.status, "not_configured");
    assert.deepEqual(unavailable.requiredEnvironment, keys);

    for (const key of keys) process.env[key] = "test-value";
    assert.equal(getBuilderAvailability("saas").status, "ready");
  } finally {
    for (const key of keys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
});

test("mobile builds require Expo configuration while browser games need no native build service", () => {
  const keys = ["EXPO_TOKEN", "GODOT_BUILD_SERVICE_URL", "GODOT_BUILD_SERVICE_TOKEN"];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    assert.equal(getBuilderAvailability("mobile_app").status, "not_configured");
    assert.equal(getBuilderAvailability("mobile_app").id, "expo-eas");
    assert.equal(getBuilderAvailability("game").status, "ready");
    assert.equal(getBuilderAvailability("game").id, "browser-game-studio");
    assert.deepEqual(getBuilderAvailability("game").requiredEnvironment, []);
  } finally {
    for (const key of keys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
});

test("central NGN pricing uses exact prepaid interval totals and kobo integers", () => {
  assert.equal(PLAN_CURRENCY, "NGN");
  assert.equal(getPlanPriceNgn("standard", "monthly"), 12_500);
  assert.equal(getPlanPriceNgn("standard", "quarterly"), 35_625);
  assert.equal(getPlanPriceNgn("standard", "yearly"), 125_000);
  assert.equal(getPlanPriceNgn("pro", "monthly"), 24_900);
  assert.equal(getPlanPriceNgn("pro", "quarterly"), 70_965);
  assert.equal(getPlanPriceNgn("pro", "yearly"), 249_000);
  assert.equal(getPlanPriceNgn("business", "monthly"), 52_000);
  assert.equal(getPlanPriceNgn("business", "quarterly"), 148_200);
  assert.equal(getPlanPriceNgn("business", "yearly"), 520_000);
  assert.equal(getPlanPriceNgn("team", "monthly"), 55_000);
  assert.equal(getPlanPriceNgn("team", "quarterly"), 156_750);
  assert.equal(getPlanPriceNgn("team", "yearly"), 550_000);
  assert.equal(getPlanPrice("unlimited", "yearly"), 52_000_000);
  assert.equal(getPlan("business").key, "unlimited");
  assert.equal(getPlanDisplayName("unlimited"), "BUSINESS");
  assert.equal(resolvePaidPlan("business"), "unlimited");
  assert.equal(resolvePaidPlan("team"), "team");
  assert.equal(formatNairaKobo(1_250_000), "₦12,500");
  for (const plan of ["standard", "pro", "business", "team"]) {
    for (const period of ["monthly", "quarterly", "yearly"]) {
      assert.equal(Number.isSafeInteger(getPlanPrice(plan, period)), true);
    }
  }
});
