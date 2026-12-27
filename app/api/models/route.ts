import { NextRequest, NextResponse } from 'next/server';
import { getProfile, isPlatformOwner } from '@/lib/auth';
import { getBramModelOptions } from '@/lib/ai/model-catalog';
import { getEffectiveUserPlan } from '@/lib/plan-access';
import { getBramModelEntitlement, normalizeBramModelId } from '@/lib/bram/model-entitlements';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Sign in to view Bram model options.' }, { status: 401 });
  const founder = ctx.user.email?.toLowerCase() === 'leonardudoh5@gmail.com' || ctx.profile?.role === 'founder' || isPlatformOwner(ctx.profile);
  const plan = await getEffectiveUserPlan(ctx.user.id, founder);
  const models = getBramModelOptions().map(model => {
    const id = normalizeBramModelId(model.id) || 'auto';
    const entitlement = getBramModelEntitlement(plan.key, id, founder);
    if (entitlement.access === 'locked') return { ...model, locked: true, badge: 'PRO', requiredPlan: entitlement.requiredPlan || 'pro', description: 'Unlock deeper multi-file reasoning and architecture with Standard preview or Pro.' };
    if (entitlement.access === 'daily-preview') return { ...model, locked: false, badge: '10/DAY', previewLimit: entitlement.limit };
    if (entitlement.access === 'monthly-preview') return { ...model, locked: false, badge: 'PREVIEW', previewLimit: entitlement.limit };
    return { ...model, locked: false };
  });
  return NextResponse.json({
    models,
    plan: plan.key,
    responseSpeeds: ['fast', 'deep'],
  }, { headers: { 'Cache-Control': 'no-store' } });
}
