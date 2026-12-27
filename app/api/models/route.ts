import { NextRequest, NextResponse } from 'next/server';
import { getProfile, isPlatformOwner } from '@/lib/auth';
import { getBramModelOptions } from '@/lib/ai/model-catalog';
import { getEffectiveUserPlan } from '@/lib/plan-access';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Sign in to view Bram model options.' }, { status: 401 });
  const founder = ctx.user.email?.toLowerCase() === 'leonardudoh5@gmail.com' || ctx.profile?.role === 'founder' || isPlatformOwner(ctx.profile);
  const plan = await getEffectiveUserPlan(ctx.user.id, founder);
  const models = getBramModelOptions().map(model => {
    if (founder || ['pro', 'business', 'team', 'unlimited'].includes(plan.key)) return { ...model, locked: false };
    if (model.id === 'bram_pro' && plan.key === 'free') return { ...model, locked: true, badge: 'PRO', requiredPlan: 'standard', description: 'Unlock deeper multi-file reasoning and architecture with Standard preview or Pro.' };
    if (model.id === 'bram_pro' && plan.key === 'standard') return { ...model, locked: false, badge: 'PREVIEW', previewLimit: 15 };
    if (model.id === 'bram_fast' && plan.key === 'free') return { ...model, locked: false, badge: '10/DAY', previewLimit: 10 };
    return { ...model, locked: false };
  });
  return NextResponse.json({
    models,
    plan: plan.key,
    responseSpeeds: ['fast', 'deep'],
  }, { headers: { 'Cache-Control': 'no-store' } });
}
