import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { redactSensitiveText } from '@/lib/bram/guardrails';

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const db = adminSupabase();
  const [events, usage, runs] = await Promise.all([
    db.from('system_events').select('id,kind,title,severity,created_at').eq('user_id', ctx.user.id).order('created_at', { ascending: false }).limit(40),
    db.from('ai_usage').select('id,feature,created_at').eq('user_id', ctx.user.id).order('created_at', { ascending: false }).limit(20),
    db.from('agent_runs').select('id,agent_id,status,created_at').eq('user_id', ctx.user.id).order('created_at', { ascending: false }).limit(20),
  ]);
  if (events.error && events.error.code !== '42P01') return NextResponse.json({ error: 'Observability data unavailable' }, { status: 500 });
  const merged = [
    ...(events.data || []),
    ...(usage.data || []).map(x => ({ id: `usage-${x.id}`, kind: 'ai', title: `Bram used ${x.feature}`, severity: 'INFO', created_at: x.created_at })),
    ...(runs.data || []).map(x => ({ id: `run-${x.id}`, kind: 'agent', title: `${x.agent_id} run ${x.status}`, severity: x.status === 'failed' ? 'ERROR' : x.status === 'completed' ? 'COMPLETED' : 'RUNNING', created_at: x.created_at })),
  ].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)).slice(0, 60);
  return NextResponse.json({ events: merged });
}

export async function POST(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const limited = await enforceUserRateLimit(ctx.user.id, 'client-runtime-error-report', 10, 60);
  if (limited) return limited;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.message !== 'string') {
    return NextResponse.json({ error: 'A valid error message is required.' }, { status: 400 });
  }
  const route = typeof body.route === 'string' && /^\/app(?:\/[^?#]*)?$/.test(body.route) ? body.route.slice(0, 160) : '/app';
  const message = redactSensitiveText(body.message).slice(0, 4000);
  const stack = typeof body.stack === 'string' ? redactSensitiveText(body.stack).slice(0, 12000) : '';
  const digest = typeof body.digest === 'string' ? body.digest.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
  const boundary = body.boundary === 'global' ? 'global' : 'app-route';

  const { error } = await adminSupabase().from('error_events').insert({
    user_id: ctx.user.id,
    request_id: crypto.randomUUID(),
    environment: process.env.NODE_ENV || 'production',
    route,
    severity: 'ERROR',
    error_type: 'CLIENT_RUNTIME_ERROR',
    message,
    metadata: { digest: digest || null, stack: stack || null, boundary },
  });
  if (error) {
    console.error('[observability] Client error event persistence failed', { code: error.code });
    return NextResponse.json({ error: 'Error report could not be saved.' }, { status: 503 });
  }
  return NextResponse.json({ ok: true }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
}
