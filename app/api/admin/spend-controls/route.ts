import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';
import { requireTrustedOwner } from '@/lib/admin-intelligence-auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function numberField(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export async function GET(req: NextRequest) {
  const owner = await requireTrustedOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner 2FA and trusted device required.' }, { status: 403 });
  const db = adminSupabase();
  const [policy, prices, reservations, events] = await Promise.all([
    db.from('platform_spend_controls').select('*').eq('id', 1).maybeSingle(),
    db.from('ai_model_pricing').select('id,provider,model,service_tier,active').eq('active', true).in('service_tier', ['paid', 'free']),
    db.from('platform_spend_reservations').select('estimated_usd,actual_usd,status,created_at').gte('created_at', new Date(Date.now() - 31 * 86400000).toISOString()).in('status', ['reserved','settled','estimated_failed','uncertain']).limit(5000),
    db.from('platform_spend_events').select('event_type,reason,created_at').order('created_at', { ascending: false }).limit(20),
  ]);
  if (policy.error || prices.error || reservations.error || events.error) return NextResponse.json({ error: 'Spending controls could not be loaded. Apply the Braverton spending-controls migration and retry.' }, { status: 503 });
  const rows = reservations.data || [];
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0,0,0,0);
  const dayStart = new Date(); dayStart.setUTCHours(0,0,0,0);
  const spend = (items: typeof rows) => items.reduce((sum, row) => sum + Number(row.actual_usd ?? row.estimated_usd ?? 0), 0);
  const monthRows = rows.filter(row => new Date(row.created_at) >= monthStart);
  const dayRows = rows.filter(row => new Date(row.created_at) >= dayStart);
  return NextResponse.json({
    policy: policy.data,
    pricing: { activeModels: prices.data?.length || 0, models: (prices.data || []).map(row => ({ provider: row.provider, model: row.model })) },
    usage: { monthUsd: spend(monthRows), dayUsd: spend(dayRows), reservedUsd: spend(rows.filter(row => row.status === 'reserved')) },
    events: events.data || [],
    generatedAt: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const owner = await requireTrustedOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner 2FA and trusted device required.' }, { status: 403 });
  const rateLimited = await enforceUserRateLimit(owner.user.id, 'admin-spend-controls-write', 5, 60);
  if (rateLimited) return rateLimited;
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > 4096) return NextResponse.json({ error: 'Spending-control request is too large.' }, { status: 413 });
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Send valid spending-control settings.' }, { status: 400 });
  const monthly = numberField(body.monthlyBudgetUsd);
  const daily = numberField(body.dailyBudgetUsd);
  const perRequest = numberField(body.perRequestBudgetUsd);
  const warning = Number(body.warningThresholdPct);
  if (!monthly || !daily || !perRequest || daily > monthly || perRequest > daily || !Number.isInteger(warning) || warning < 50 || warning > 95) {
    return NextResponse.json({ error: 'Set positive monthly, daily and per-request limits in USD. Daily must not exceed monthly, per-request must not exceed daily, and warning threshold must be 50–95%.' }, { status: 400 });
  }
  if (monthly > 1000000 || daily > 1000000 || perRequest > 1000000) return NextResponse.json({ error: 'The configured spending limit is outside the supported range.' }, { status: 400 });
  const db = adminSupabase();
  const { count, error: priceError } = await db.from('ai_model_pricing').select('id', { count: 'exact', head: true }).eq('active', true).in('service_tier', ['paid', 'free']);
  if (priceError) return NextResponse.json({ error: 'Verified model pricing could not be checked.' }, { status: 503 });
  const enabled = body.enabled === true;
  if (enabled && !count) return NextResponse.json({ error: 'Add verified model prices in AI Intelligence before enabling hard spending limits.' }, { status: 409 });
  const { error } = await db.from('platform_spend_controls').upsert({
    id: 1,
    currency: 'USD',
    monthly_budget_usd: monthly,
    daily_budget_usd: daily,
    per_request_budget_usd: perRequest,
    warning_threshold_pct: warning,
    enabled,
    hard_stop: true,
    updated_by: owner.user.id,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' });
  if (error) return NextResponse.json({ error: 'Spending-control settings could not be saved.' }, { status: 503 });
  await db.from('admin_logs').insert({ user_id: owner.user.id, action: 'platform_spend_controls_updated', device: req.headers.get('user-agent') || 'unknown' });
  return NextResponse.json({ ok: true, enabled, hardStop: true }, { headers: { 'Cache-Control': 'no-store' } });
}
