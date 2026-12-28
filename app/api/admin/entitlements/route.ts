import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
import { getPlan } from '@/lib/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const PLAN_KEYS = new Set(['free', 'standard', 'pro', 'business', 'unlimited', 'team']);

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const query = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 120);
  if (query.length < 2) return NextResponse.json({ users: [] }, { headers: { 'Cache-Control': 'no-store' } });
  const db = adminSupabase();
  const { data, error } = await db.from('profiles')
    .select('id,email,full_name,role')
    .or(`email.ilike.%${query.replace(/[,%()]/g, '')}%,full_name.ilike.%${query.replace(/[,%()]/g, '')}%`)
    .limit(25);
  if (error) return NextResponse.json({ error: 'Account search is unavailable.' }, { status: 503 });
  const users = await Promise.all((data || []).map(async (profile) => {
    const [{ data: effective }, { data: override }] = await Promise.all([
      db.from('subscriptions').select('plan,status,starts_at,current_period_start,ends_at,current_period_end').eq('user_id', profile.id).eq('status', 'active').or('starts_at.is.null,starts_at.lte.' + new Date().toISOString()).or('current_period_start.is.null,current_period_start.lte.' + new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      db.from('owner_plan_entitlement_overrides').select('id,plan_key,starts_at,expires_at,reason,created_at,revoked_at').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    return { ...profile, subscription: effective, latest_override: override };
  }));
  return NextResponse.json({ users }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as {
    action?: unknown; userId?: unknown; plan?: unknown; reason?: unknown; expiresAt?: unknown; overrideId?: unknown;
  } | null;
  if (!body || typeof body.userId !== 'string') return NextResponse.json({ error: 'A target account is required.' }, { status: 400 });
  const db = adminSupabase();
  const { data: target, error: targetError } = await db.from('profiles').select('id,email,role').eq('id', body.userId).maybeSingle();
  if (targetError || !target) return NextResponse.json({ error: 'Target account was not found.' }, { status: 404 });
  if (target.id === owner.user.id) return NextResponse.json({ error: 'Owner entitlement overrides cannot be assigned to the acting owner account.' }, { status: 400 });

  if (body.action === 'revoke') {
    if (typeof body.overrideId !== 'string') return NextResponse.json({ error: 'An override ID is required.' }, { status: 400 });
    const { data, error } = await db.from('owner_plan_entitlement_overrides')
      .update({ revoked_at: new Date().toISOString(), revoked_by: owner.user.id, revoke_reason: typeof body.reason === 'string' ? body.reason.trim().slice(0, 1000) : 'Revoked by platform owner' })
      .eq('id', body.overrideId).eq('user_id', target.id).is('revoked_at', null)
      .select('id,plan_key,revoked_at').maybeSingle();
    if (error) return NextResponse.json({ error: 'Entitlement override could not be revoked.' }, { status: 503 });
    if (!data) return NextResponse.json({ error: 'No active matching override was found.' }, { status: 404 });
    return NextResponse.json({ revoked: data });
  }

  if (body.action !== 'assign' || typeof body.plan !== 'string' || !PLAN_KEYS.has(body.plan) || typeof body.reason !== 'string' || body.reason.trim().length < 5 || body.reason.length > 1000) {
    return NextResponse.json({ error: 'Provide a valid plan and an administrative reason of at least five characters.' }, { status: 400 });
  }
  let expiresAt: string | null = null;
  if (body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== '') {
    if (typeof body.expiresAt !== 'string' || !Number.isFinite(Date.parse(body.expiresAt)) || Date.parse(body.expiresAt) <= Date.now()) {
      return NextResponse.json({ error: 'Expiration must be a future date.' }, { status: 400 });
    }
    expiresAt = new Date(body.expiresAt).toISOString();
  }
  const planKey = body.plan === 'business' ? 'unlimited' : body.plan;
  // Validate against the canonical plan catalogue before writing the override.
  getPlan(planKey);
  const { data: inserted, error: insertError } = await db.from('owner_plan_entitlement_overrides').insert({
    user_id: target.id, plan_key: planKey, starts_at: new Date().toISOString(),
    expires_at: expiresAt, reason: body.reason.trim(), assigned_by: owner.user.id,
  }).select('id,user_id,plan_key,starts_at,expires_at,reason,assigned_by,created_at').single();
  if (insertError || !inserted) return NextResponse.json({ error: 'Manual entitlement could not be saved.' }, { status: 503 });
  // Retire previous active overrides only after the replacement exists. If the
  // history update fails, revoke the new row too rather than leave ambiguous precedence.
  const { error: retireError } = await db.from('owner_plan_entitlement_overrides')
    .update({ revoked_at: new Date().toISOString(), revoked_by: owner.user.id, revoke_reason: 'Superseded by a newer owner assignment' })
    .eq('user_id', target.id).is('revoked_at', null).neq('id', inserted.id);
  if (retireError) {
    await db.from('owner_plan_entitlement_overrides').update({
      revoked_at: new Date().toISOString(), revoked_by: owner.user.id, revoke_reason: 'Assignment rolled back because prior override history could not be updated',
    }).eq('id', inserted.id);
    return NextResponse.json({ error: 'Could not safely replace the previous manual entitlement.' }, { status: 503 });
  }
  return NextResponse.json({ override: inserted, payment_required: false, checkout_started: false }, { status: 201 });
}
