import { NextRequest, NextResponse } from 'next/server';
import { getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan } from '@/lib/plan-access';
import { getBramMessageQuotaStatus, isBramQuotaFounder } from '@/lib/bram/message-quota';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req).catch(() => null);
  if (!ctx) return NextResponse.json({ error: 'Sign in to view your Bram message allowance.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  try {
    const bypass = isPlatformOwner(ctx.profile) || isBramQuotaFounder(ctx.profile, ctx.user.email, ctx.user.id);
    const plan = await getEffectiveUserPlan(ctx.user.id, bypass);
    const status = await getBramMessageQuotaStatus(ctx.user.id, plan, bypass);
    return NextResponse.json(status, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Bram message allowance could not be verified.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
