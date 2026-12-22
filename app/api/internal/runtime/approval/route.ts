import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function verify(secret: string, body: Record<string, unknown>) {
  if (typeof body.job_id !== 'string' || typeof body.user_id !== 'string' ||
      typeof body.approval_id !== 'string' || typeof body.mode !== 'string' ||
      !['request', 'poll'].includes(body.mode) || !['navigation', 'action'].includes(String(body.type)) ||
      typeof body.signature !== 'string') return false;
  const type = String(body.type);
  const hostname = typeof body.hostname === 'string' ? body.hostname : '';
  const targetUrl = typeof body.url === 'string' ? body.url : '';
  const intent = typeof body.intent === 'string' ? body.intent : '';
  const expected = createHmac('sha256', secret)
    .update([body.mode, body.job_id, body.user_id, body.approval_id, type, hostname, targetUrl, intent].join('.')).digest();
  let supplied: Buffer;
  try { supplied = Buffer.from(body.signature, 'hex'); } catch { return false; }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET || '';
  if (secret.length < 32 || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || !verify(secret, body)) return NextResponse.json({ error: 'Invalid runtime approval signature.' }, { status: 403 });
  const jobId = String(body.job_id);
  const userId = String(body.user_id);
  const approvalId = String(body.approval_id);
  const db = adminSupabase();
  const { data, error } = await db.from('private_runtime_jobs')
    .select('id,kind,status,metadata')
    .eq('id', jobId).eq('owner_id', userId).eq('kind', 'browser').maybeSingle();
  if (error || !data || data.status !== 'running') return NextResponse.json({ error: 'Active browser job not found.' }, { status: 404 });
  const metadata = data.metadata && typeof data.metadata === 'object' && !Array.isArray(data.metadata)
    ? data.metadata as Record<string, unknown> : {};
  if (body.mode === 'request') {
    const type = body.type === 'action' ? 'action' : 'navigation';
    const hostname = typeof body.hostname === 'string' ? body.hostname.toLowerCase() : '';
    const targetUrl = typeof body.url === 'string' ? body.url : '';
    const intent = typeof body.intent === 'string' ? body.intent.trim().slice(0, 500) : '';
    const validHost = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(hostname);
    let parsedTarget: URL | null = null;
    try { parsedTarget = new URL(targetUrl); } catch { parsedTarget = null; }
    const validTarget = Boolean(parsedTarget && parsedTarget.protocol === 'https:' &&
      !parsedTarget.username && !parsedTarget.password &&
      parsedTarget.hostname.toLowerCase() === hostname &&
      !parsedTarget.hostname.includes(':') &&
      !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(parsedTarget.hostname));
    if ((type === 'navigation' && (!validHost || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal') ||
        targetUrl.length > 2048 || !validTarget)) ||
        (type === 'action' && (!intent || /password|one-time-code|credit card|bank account|payment details/i.test(intent)))) {
      return NextResponse.json({ error: 'Invalid browser approval request.' }, { status: 400 });
    }
    const current = metadata.approval_request && typeof metadata.approval_request === 'object' && !Array.isArray(metadata.approval_request)
      ? metadata.approval_request as Record<string, unknown> : null;
    const currentExpiry = typeof current?.expires_at === 'string' ? Date.parse(current.expires_at) : Number.NaN;
    if (current && current.status === 'pending' && current.id !== approvalId &&
        (!Number.isFinite(currentExpiry) || currentExpiry > Date.now())) {
      return NextResponse.json({ error: 'Another browser approval is already pending.' }, { status: 409 });
    }
    const approval = {
      id: approvalId, type,
      ...(type === 'navigation' ? { hostname, url: targetUrl.slice(0, 2048) } : { intent }),
      status: 'pending', requested_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 8 * 60 * 1000).toISOString(),
    };
    const updated = await db.from('private_runtime_jobs').update({ metadata: { ...metadata, approval_request: approval } })
      .eq('id', jobId).eq('owner_id', userId).eq('status', 'running').eq('metadata', metadata)
      .select('id').maybeSingle();
    if (updated.error || !updated.data) return NextResponse.json({ error: 'Approval request could not be saved.' }, { status: 409 });
    return NextResponse.json({ status: 'pending', approval_id: approvalId, hostname, expires_at: approval.expires_at });
  }
  const approval = metadata.approval_request && typeof metadata.approval_request === 'object' && !Array.isArray(metadata.approval_request)
    ? metadata.approval_request as Record<string, unknown> : null;
  if (!approval || approval.id !== approvalId) return NextResponse.json({ status: 'missing' });
  const expiresAt = typeof approval.expires_at === 'string' ? Date.parse(approval.expires_at) : Number.NaN;
  if (approval.status === 'pending' && (!Number.isFinite(expiresAt) || expiresAt <= Date.now())) {
    return NextResponse.json({ status: 'expired', hostname: approval.hostname || null });
  }
  return NextResponse.json({ status: approval.status, hostname: approval.hostname || null });
}
