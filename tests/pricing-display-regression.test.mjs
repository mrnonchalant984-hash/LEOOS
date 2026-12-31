import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const pricingPage = await readFile(new URL('../app/pricing/page.tsx', import.meta.url), 'utf8');
const pricingSource = await readFile(new URL('../lib/pricing.ts', import.meta.url), 'utf8');
const registry = await readFile(new URL('../lib/agents/registry.ts', import.meta.url), 'utf8');
const manager = await readFile(new URL('../lib/agents/manager.ts', import.meta.url), 'utf8');
const tools = await readFile(new URL('../lib/ai/tool-orchestrator.ts', import.meta.url), 'utf8');
const chatRoute = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
const voiceRoute = await readFile(new URL('../app/api/voice/route.ts', import.meta.url), 'utf8');
const planMigration = await readFile(new URL('../supabase/migrations/20261228130000_align_plan_credits_and_hosting_renewal_period.sql', import.meta.url), 'utf8');
const hostingMigration = await readFile(new URL('../supabase/migrations/20261228150000_align_hosting_entitlements_with_paid_plans.sql', import.meta.url), 'utf8');
const subscriptionMigration = await readFile(new URL('../supabase/migrations/20261228160000_preserve_prepaid_access_and_sync_hosting.sql', import.meta.url), 'utf8');
const planAccess = await readFile(new URL('../lib/plan-access.ts', import.meta.url), 'utf8');
const creditMigration = await readFile(new URL('../supabase/migrations/20261228182628_align_feature_credit_resets_to_billing_cycle.sql', import.meta.url), 'utf8');
const accessSource = await readFile(new URL('../lib/access.ts', import.meta.url), 'utf8');
const authSource = await readFile(new URL('../lib/auth.ts', import.meta.url), 'utf8');

test('public pricing renders synchronously from the canonical pricing module', () => {
  assert.match(pricingPage, /getPlanPrice\(publicPlanToInternal\[publicKey\], period\)/);
  assert.match(pricingPage, /formatAmount\(amount\)/);
  assert.doesNotMatch(pricingPage, /fetch\(["']\/api\/pricing/);
  assert.doesNotMatch(pricingPage, /priceState/);
  assert.match(pricingSource, /planPricingNgn/);
});

test('every AI specialist can read canonical Braverton pricing without write permissions', () => {
  assert.match(registry, /for \(const agent of rawDefs\)[\s\S]*agent\.allowedTools\.push\('price_read'\)/);
  assert.match(manager, /allowPriceRead: agent\.allowedTools\.includes\('price_read'\)/);
  assert.match(manager, /call list_braverton_prices/);
  assert.match(chatRoute, /pricingWorkflow/);
  assert.match(chatRoute, /allowPriceRead: !customAgent/);
  assert.match(voiceRoute, /asksPricing/);
  assert.match(voiceRoute, /allowPriceRead: asksPricing/);
  assert.match(voiceRoute, /planAllows\(voicePlan, 'voice'\)/);
  assert.match(voiceRoute, /Voice interaction is available on Pro, Business and Team plans/);
  assert.match(tools, /if \(!options\?\.allowPriceRead\)/);
  assert.match(tools, /auto_renew: false/);
  assert.match(tools, /prepaid_plan_access/);
});

test('public pricing advertises the five-seat Team plan and post-trial hosting rate', () => {
  assert.match(pricingSource, /monthlyPriceNgn: 49_000/);
  assert.match(pricingSource, /quarterly: Math\.round\(monthly \* 3 \* 0\.95\)/);
  assert.match(pricingSource, /yearly: monthly \* 10/);
  assert.match(pricingSource, /seats: 5/);
  assert.match(pricingPage, /plan\.limits\.seats/);
  assert.match(pricingPage, /const recommended = publicKey === \"pro\"/);
  assert.doesNotMatch(pricingPage, /const recommended = publicKey === \"team\"/);
  assert.match(pricingPage, /₦5,000 per month/);
  assert.match(pricingPage, /monthlyMessages/);
  assert.match(hostingMigration, /p_plan_key text/);
  assert.match(hostingMigration, /p_paid_until timestamptz/);
  assert.match(hostingMigration, /paid_hosting boolean/);
  assert.match(hostingMigration, /status = 'active'/);
  assert.match(subscriptionMigration, /coalesce\(s\.ends_at, s\.current_period_end\) > p_paid_at/);
  assert.match(subscriptionMigration, /coalesce\(s\.ends_at, s\.current_period_end\) <= p_paid_at/);
  assert.match(subscriptionMigration, /update public\.hosting_subscriptions/);
  assert.match(planAccess, /starts_at\.is\.null,starts_at\.lte\./);
  assert.match(planAccess, /current_period_start\.is\.null,current_period_start\.lte\./);
  assert.match(authSource, /starts_at\.is\.null,starts_at\.lte\./);
  assert.match(authSource, /current_period_start\.is\.null,current_period_start\.lte\./);
  assert.match(authSource, /subscriptionStart/);
  assert.match(creditMigration, /credit_row\.last_reset < window_start/);
  assert.match(creditMigration, /consume_user_credit\(uuid, text, integer, boolean, integer, timestamptz\)/);
});

test('pricing makes AI mockups and code review included plan capabilities, not one-time service purchases', async () => {
  const page = await readFile(new URL('../app/pricing/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /Free and Standard include the core Bram workspace/);
  assert.doesNotMatch(page, /Every plan includes Bram&apos;s core AI capabilities, including AI mockups, code review, voice, research/);
  assert.match(page, /plan\.features\.map/);
});

test('pricing configuration no longer exposes a separate one-time AI service catalog', () => {
  assert.doesNotMatch(pricingSource, /oneTimeServices/);
  assert.match(pricingSource, /code-review/);
  assert.match(pricingSource, /image-generation/);
});


test('plan allowances and hosting renewal periods match the public catalog', () => {
  assert.match(pricingSource, /monthlyPriceNgn: 12_500/);
  assert.match(pricingSource, /monthlyPriceNgn: 31_500/);
  assert.match(pricingSource, /monthlyPriceNgn: 63_000/);
  assert.match(pricingSource, /monthlyPriceNgn: 49_000/);
  assert.match(planMigration, /when 'team' then 100/);
  assert.match(planMigration, /period_end := period_start \+ interval '1 month'/);
  assert.match(planMigration, /apply_verified_hosting_renewal_payment/);
  assert.match(planMigration, /apply_verified_subscription_payment/);
  assert.match(accessSource, /getPlanMonthlyUsageWindow\(plan\.subscription\)/);
  assert.match(accessSource, /monthlyAllowanceWindowStart: allowanceWindow\.startAt/);
});
