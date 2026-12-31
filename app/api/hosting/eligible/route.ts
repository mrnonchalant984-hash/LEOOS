import { createHmac } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const secret = process.env.CRON_SECRET || process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: 'Hosting renewal is not configured.' }, { status: 503 });

  const { data, error } = await adminSupabase()
    .from('hosting_subscriptions')
    .select('id,plan,status,ends_at,website_project_id,website_projects!inner(id,owner_user_id,business_name,custom_domain,live_url)')
    .eq('website_projects.owner_user_id', ctx.user.id)
    .eq('plan', 'free_trial')
    .in('status', ['expired', 'active'])
    .lte('ends_at', new Date().toISOString())
    .order('ends_at', { ascending: false });

  if (error) return NextResponse.json({ error: 'Eligible hosting renewals could not be loaded.' }, { status: 503 });
  const items = (data || []).flatMap((row) => {
    const project = Array.isArray(row.website_projects) ? row.website_projects[0] : row.website_projects;
    if (!project || project.owner_user_id !== ctx.user.id) return [];
    return [{
      hosting_id: row.id,
      token: createHmac('sha256', secret).update(row.id).digest('hex'),
      project_id: project.id,
      project_name: project.business_name || 'Website project',
      domain: project.custom_domain || project.live_url || null,
      ends_at: row.ends_at,
      monthly_price_ngn: 5000,
    }];
  });
  return NextResponse.json({ renewals: items }, { headers: { 'Cache-Control': 'private, no-store' } });
}
