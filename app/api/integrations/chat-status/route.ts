import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { getChatIntegrationStatus } from '@/lib/integrations/chat-status';

export const runtime = 'nodejs';
export async function GET(request: NextRequest) {
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Sign in to check your integrations.' }, { status: 401 });
  const projectId = request.nextUrl.searchParams.get('project_id');
  try {
    const status = await getChatIntegrationStatus(ctx.user.id, projectId);
    return NextResponse.json(status, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Integration status could not be verified.' }, { status: 503 });
  }
}
