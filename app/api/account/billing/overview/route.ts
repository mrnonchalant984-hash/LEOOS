import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getUserFromRequest } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Sign in to view billing.' }, { status: 401 });
  const db = adminSupabase();
  const [builder, api, builderPayments, apiPayments] = await Promise.all([
    db.from('subscriptions').select('plan,billing_period,status,current_period_start,current_period_end,ends_at,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('api_plan_subscriptions').select('plan_key,status,current_period_end,credits_remaining,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('payments').select('reference,plan,billing_period,currency,amount_kobo,status,paid_at,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
    db.from('api_plan_payments').select('reference,plan_key,currency,amount_minor,status,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
  ]);
  if (builder.error || api.error || builderPayments.error || apiPayments.error) {
    return NextResponse.json({ error: 'Your billing records could not be loaded.' }, { status: 503 });
  }
  const payments = [
    ...(builderPayments.data || []).map(row => ({
      product: 'Braverton Builder',
      plan: row.plan,
      currency: row.currency,
      amountMinor: row.amount_kobo,
      status: row.status,
      date: row.paid_at || row.created_at,
      period: row.billing_period,
      reference: row.reference,
    })),
    ...(apiPayments.data || []).map(row => ({
      product: 'Developer API',
      plan: row.plan_key,
      currency: row.currency,
      amountMinor: row.amount_minor,
      status: row.status,
      date: row.created_at,
      period: null,
      reference: row.reference,
    })),
  ].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,10);
  return NextResponse.json({
    builderSubscription: builder.data,
    apiSubscription: api.data,
    payments,
    generatedAt: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
