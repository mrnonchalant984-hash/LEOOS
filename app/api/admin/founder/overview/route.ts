import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';
import { requireTrustedOwner } from '@/lib/admin-intelligence-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function count(query: PromiseLike<{ count: number | null; error: unknown }>) {
  try { const result = await query; return result.error ? null : result.count; }
  catch { return null; }
}
async function rows<T>(query: PromiseLike<{ data: T[] | null; error: unknown }>) {
  try { const result = await query; return result.error ? null : result.data || []; }
  catch { return null; }
}
function addCurrency(totals: Map<string, { amount: number; transactions: number }>, currencyValue: unknown, minorValue: unknown) {
  const currency = typeof currencyValue === 'string' ? currencyValue.trim().toUpperCase() : '';
  const minor = Number(minorValue);
  if (minorValue == null || !/^[A-Z]{3}$/.test(currency) || !Number.isFinite(minor) || minor < 0) return;
  const current = totals.get(currency) || { amount: 0, transactions: 0 };
  current.amount += minor / 100;
  current.transactions += 1;
  totals.set(currency, current);
}

export async function GET(req: NextRequest) {
  const owner = await requireTrustedOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner 2FA and trusted device required.' }, { status: 403 });
  const db = adminSupabase();
  const now = new Date();
  const nowIso = now.toISOString();
  const since30 = new Date(now.getTime() - 30 * 86400000).toISOString();
  const since7 = new Date(now.getTime() - 7 * 86400000).toISOString();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const next7 = new Date(now.getTime() + 7 * 86400000).getTime();

  const [
    customers, activeSubscriptions, apiSubscriptions, activeApiKeys, aiRequests,
    activeProducts, pendingProducts, marketplaceOrders, newLeads, pendingAgentApprovals,
    pendingToolApprovals, queuedAgentJobs, failedAgentJobs, queuedWorkflowJobs,
    failedWorkflowJobs, securityEvents, onboardingIncomplete, activeAffiliates,
    affiliateClicks30d, affiliateCommissions30d, remindersSent30d, expiredSubscriptions30d,
    expiringRows, payments, apiPayments, marketplacePayments,
  ] = await Promise.all([
    count(db.from('profiles').select('id', { count: 'exact', head: true })),
    count(db.from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active')),
    count(db.from('api_plan_subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active')),
    count(db.from('api_keys').select('id', { count: 'exact', head: true }).eq('revoked', false)),
    count(db.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', since30)),
    count(db.from('marketplace_products').select('id', { count: 'exact', head: true }).eq('status', 'active')),
    count(db.from('marketplace_products').select('id', { count: 'exact', head: true }).eq('status', 'pending_review')),
    count(db.from('marketplace_orders').select('id', { count: 'exact', head: true })),
    count(db.from('business_leads').select('id', { count: 'exact', head: true }).gte('created_at', since30)),
    count(db.from('agent_approvals').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    count(db.from('mcp_remote_tool_approvals').select('tool_name', { count: 'exact', head: true }).is('approved_at', 'is', null)),
    count(db.from('agent_jobs').select('id', { count: 'exact', head: true }).eq('status', 'queued')),
    count(db.from('agent_jobs').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('updated_at', since7)),
    count(db.from('workflow_jobs').select('id', { count: 'exact', head: true }).eq('status', 'queued')),
    count(db.from('workflow_jobs').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('updated_at', since7)),
    count(db.from('security_events').select('id', { count: 'exact', head: true }).gte('created_at', since7)),
    count(db.from('profiles').select('id', { count: 'exact', head: true }).eq('onboarding_completed', false)),
    count(db.from('marketplace_affiliates').select('user_id', { count: 'exact', head: true }).eq('status', 'approved')),
    count(db.from('marketplace_affiliate_clicks').select('id', { count: 'exact', head: true }).gte('clicked_at', since30)),
    count(db.from('marketplace_affiliate_commissions').select('id', { count: 'exact', head: true }).gte('created_at', since30)),
    count(db.from('subscription_reminder_deliveries').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('sent_at', since30)),
    count(db.from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'expired').gte('updated_at', since30)),
    rows(db.from('subscriptions').select('id,current_period_end,ends_at,status').eq('status', 'active').limit(5000)),
    rows(db.from('payments').select('currency,amount_kobo,created_at,status,verified_at').eq('status', 'success').not('verified_at', 'is', null).gte('created_at', monthStart).limit(5000)),
    rows(db.from('api_plan_payments').select('currency,amount_minor,created_at,status,verified_at').eq('status', 'success').not('verified_at', 'is', null).gte('created_at', monthStart).limit(5000)),
    rows(db.from('marketplace_orders').select('currency,total_kobo,created_at,paid_at').not('paid_at', 'is', null).gte('created_at', monthStart).limit(5000)),
  ]);

  const expiringSubscriptions7d = expiringRows
    ? expiringRows.filter(row => {
        const expiry = row.ends_at || row.current_period_end;
        if (!expiry) return false;
        const time = new Date(expiry).getTime();
        return Number.isFinite(time) && time >= now.getTime() && time <= next7;
      }).length
    : null;

  const revenue = new Map<string, { amount: number; transactions: number }>();
  for (const row of payments || []) addCurrency(revenue, row.currency, row.amount_kobo);
  for (const row of apiPayments || []) addCurrency(revenue, row.currency, row.amount_minor);
  for (const row of marketplacePayments || []) addCurrency(revenue, row.currency, row.total_kobo);
  const revenueByCurrency = [...revenue.entries()].map(([currency, value]) => ({
    currency, amount: Number(value.amount.toFixed(2)), transactions: value.transactions,
  })).sort((a,b)=>a.currency.localeCompare(b.currency));

  return NextResponse.json({
    metrics: {
      customers, activeSubscriptions, apiSubscriptions, activeApiKeys, aiRequests30d: aiRequests,
      activeMarketplaceProducts: activeProducts, pendingMarketplaceProducts: pendingProducts, marketplaceOrders, newLeads30d: newLeads,
    },
    operations: {
      pendingAgentApprovals, pendingToolApprovals, queuedAgentJobs, failedAgentJobs,
      queuedWorkflowJobs, failedWorkflowJobs, securityEvents7d: securityEvents,
    },
    growth: { activeAffiliates, affiliateClicks30d, affiliateCommissions30d },
    retention: { onboardingIncomplete, expiringSubscriptions7d, expiredSubscriptions30d, remindersSent30d },
    revenue: { byCurrency: revenueByCurrency, sourcesAvailable: [payments, apiPayments, marketplacePayments].filter(value => value !== null).length },
    generatedAt: nowIso,
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
