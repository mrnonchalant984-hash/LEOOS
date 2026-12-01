import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in or create a Braverton account before accepting this invitation.' }, { status: 401 });
  if (!ctx.user.email_confirmed_at) return NextResponse.json({ error: 'Verify your account email before accepting a team invitation.' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const token = typeof body?.token === 'string' ? body.token : '';
  if (!/^[a-f0-9]{64}$/i.test(token)) return NextResponse.json({ error: 'The invitation link is invalid.' }, { status: 400 });
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { data, error } = await adminSupabase().rpc('accept_team_invitation', {
    p_user_id: ctx.user.id,
    p_token_hash: tokenHash,
  });
  if (error) {
    const message = String(error.message || '');
    if (message.includes('invitation_email_mismatch')) return NextResponse.json({ error: 'Sign in with the same verified email address that received the invitation.' }, { status: 403 });
    if (message.includes('invitation_invalid_or_expired')) return NextResponse.json({ error: 'This invitation is invalid, already used, or expired.' }, { status: 410 });
    if (message.includes('team_plan_inactive')) return NextResponse.json({ error: 'The organization owner no longer has an active Team entitlement.' }, { status: 403 });
    if (message.includes('team_seat_limit_reached')) return NextResponse.json({ error: 'The organization has no available seat for this invitation.' }, { status: 409 });
    return NextResponse.json({ error: 'The invitation could not be accepted. Please ask the organization owner for a new link.' }, { status: 503 });
  }
  const accepted = Array.isArray(data) ? data[0] : data;
  return NextResponse.json({ accepted: true, organization_id: accepted?.organization_id, role: accepted?.role }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
