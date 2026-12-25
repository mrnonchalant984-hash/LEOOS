import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';
import { requireTrustedOwner } from '@/lib/admin-intelligence-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  const result = await query;
  return result.error ? null : result.count;
}

export async function GET(req: NextRequest) {
  const owner = await requireTrustedOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner 2FA and trusted device required.' }, { status: 403 });
  const db = adminSupabase();
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const since7 = new Date(Date.now() - 7 * 86400000).toISOString();
  const [
    customers, activeSubscriptions, apiSubscriptions, activeApiKeys, aiRequests,
    activeProducts, marketplaceOrders, newLeads, pendingAgentApprovals,
    pendingToolApprovals, queuedAgentJobs, failedAgentJobs, queuedWorkflowJobs,
    failedWorkflowJobs, securityEvents,
  ] = await Promise.all([
    count(db.from('profiles').select('id', { count: 'exact', head: true })),
    count(db.from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active')),
    count(db.from('api_plan_subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active')),
    count(db.from('api_keys').select('id', { count: 'exact', head: true }).eq('revoked', false)),
    count(db.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', since30)),
    count(db.from('marketplace_products').select('id', { count: 'exact', head: true }).eq('status', 'active')),
    count(db.from('marketplace_orders').select('id', { count: 'exact', head: true })),
    count(db.from('business_leads').select('id', { count: 'exact', head: true }).gte('created_at', since30)),
    count(db.from('agent_approvals').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    count(db.from('mcp_remote_tool_approvals').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    count(db.from('agent_jobs').select('id', { count: 'exact', head: true }).eq('status', 'queued')),
    count(db.from('agent_jobs').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('updated_at', since7)),
    count(db.from('workflow_jobs').select('id', { count: 'exact', head: true }).eq('status', 'queued')),
    count(db.from('workflow_jobs').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('updated_at', since7)),
    count(db.from('security_events').select('id', { count: 'exact', head: true }).gte('created_at', since7)),
  ]);
  return NextResponse.json({
    metrics: {
      customers, activeSubscriptions, apiSubscriptions, activeApiKeys, aiRequests30d: aiRequests,
      activeMarketplaceProducts: activeProducts, marketplaceOrders, newLeads30d: newLeads,
    },
    operations: {
      pendingAgentApprovals, pendingToolApprovals, queuedAgentJobs, failedAgentJobs,
      queuedWorkflowJobs, failedWorkflowJobs, securityEvents7d: securityEvents,
    },
    generatedAt: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
