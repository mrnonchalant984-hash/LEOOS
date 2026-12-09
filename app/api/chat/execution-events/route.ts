import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const auth = await getProfile(request);
  if (!auth) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const limited = await enforceUserRateLimit(auth.user.id, 'bram-execution-events', 240, 60);
  if (limited) return limited;

  const sessionId = request.nextUrl.searchParams.get('session_id') || '';
  const requestId = request.nextUrl.searchParams.get('request_id') || '';
  if (!UUID.test(sessionId) || !UUID.test(requestId)) {
    return NextResponse.json({ error: 'A valid chat session and request ID are required.' }, { status: 400 });
  }

  const { data, error } = await adminSupabase().from('bram_execution_events')
    .select('id,phase,event_type,status,message,created_at')
    .eq('user_id', auth.user.id)
    .eq('session_id', sessionId)
    .eq('request_id', requestId)
    .order('created_at', { ascending: true })
    .limit(80);
  if (error) return NextResponse.json({ error: 'Bram execution progress is temporarily unavailable.' }, { status: 503 });
  return NextResponse.json({ events: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } });
}
