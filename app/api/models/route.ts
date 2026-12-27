import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { getBramModelOptions } from '@/lib/ai/model-catalog';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Sign in to view Bram model options.' }, { status: 401 });
  return NextResponse.json({
    models: getBramModelOptions(),
    responseSpeeds: ['fast', 'deep'],
  }, { headers: { 'Cache-Control': 'no-store' } });
}
