import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan } from '@/lib/plan-access';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { sendSmtpMail } from '@/lib/smtp';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };

async function sendInvitationEmail(email: string, organizationName: string, role: string, inviteUrl: string) {
  const subject = `Invitation to join ${organizationName} on Braverton`;
  const message = [
    `You have been invited to join ${organizationName} on Braverton as a ${role.toLowerCase()}.`,
    '',
    'Accept the invitation using the secure link below. You must sign in or create a Braverton account with this email address.',
    '',
    inviteUrl,
    '',
    'This invitation expires in seven days. If you were not expecting it, you can ignore this email.',
  ].join('\n');

  const smtpFrom = process.env.SMTP_FROM || process.env.SMTP_FORM || process.env.CONTACT_FROM_EMAIL || '';
  if (process.env.SMTP_HOST && process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.SMTP_PASSWORD) && smtpFrom) {
    try { if (await sendSmtpMail({ to: email, from: smtpFrom, subject, text: message })) return true; } catch { /* Try Resend below. */ }
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.CONTACT_FROM_EMAIL;
  if (!apiKey || !from) return false;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [email], subject, text: message }),
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
    });
    return response.ok;
  } catch { return false; }
}

export async function POST(req: NextRequest, { params }: Context) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in before inviting a teammate.' }, { status: 401 });
  const { id } = await params;
  const { data: organization, error: organizationError } = await adminSupabase().from('organizations')
    .select('id,name,owner_user_id').eq('id', id).maybeSingle();
  if (organizationError || !organization) return NextResponse.json({ error: 'Organization not found.' }, { status: 404 });
  if (organization.owner_user_id !== ctx.user.id && !isPlatformOwner(ctx.profile)) {
    return NextResponse.json({ error: 'Only the organization owner can invite teammates.' }, { status: 403 });
  }

  const entitlement = await getEffectiveUserPlan(ctx.user.id, isPlatformOwner(ctx.profile), false);
  if (!isPlatformOwner(ctx.profile) && entitlement.key !== 'team') {
    return NextResponse.json({ error: 'Inviting teammates requires an active Team plan.' }, { status: 403 });
  }

  const limited = await enforceUserRateLimit(ctx.user.id, 'team-invitations', 10, 60 * 60);
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const role = typeof body?.role === 'string' && ['ADMIN','DEVELOPER','VIEWER'].includes(body.role) ? body.role : 'VIEWER';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: 'Enter a valid teammate email address.' }, { status: 400 });
  }
  let base: URL;
  try { base = new URL(process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin); }
  catch { return NextResponse.json({ error: 'The invitation site URL is not configured correctly.' }, { status: 503 }); }
  if (process.env.NODE_ENV === 'production' && base.protocol !== 'https:') {
    return NextResponse.json({ error: 'A verified HTTPS site URL is required for invitations.' }, { status: 503 });
  }

  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { data, error } = await adminSupabase().rpc('create_team_invitation', {
    p_organization_id: id,
    p_actor_user_id: ctx.user.id,
    p_email: email,
    p_role: role,
    p_token_hash: tokenHash,
    p_seat_limit: Math.min(entitlement.limits.seats, 2_147_483_647),
  });
  if (error) {
    const message = String(error.message || '');
    if (message.includes('team_seat_limit_reached')) return NextResponse.json({ error: 'All five Team seats are occupied or reserved by pending invitations.' }, { status: 409 });
    if (message.includes('team_invitee_already_member')) return NextResponse.json({ error: 'This account is already a member of the organization.' }, { status: 409 });
    if (message.includes('team_plan_inactive')) return NextResponse.json({ error: 'The organization owner must have an active Team entitlement.' }, { status: 403 });
    return NextResponse.json({ error: 'The invitation could not be created safely. Confirm the Team invitations migration is applied.' }, { status: 503 });
  }

  const inviteUrl = new URL('/invite', base.origin);
  inviteUrl.searchParams.set('token', token);
  const emailSent = await sendInvitationEmail(email, organization.name, role, inviteUrl.toString());
  const invitation = Array.isArray(data) ? data[0] : data;
  return NextResponse.json({
    invitation,
    invite_url: inviteUrl.toString(),
    email_sent: emailSent,
    message: emailSent ? 'Invitation email sent.' : 'Invitation created. Copy the secure invitation link and share it with the teammate.',
  }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in before managing invitations.' }, { status: 401 });
  const { id } = await params;
  const { data: organization, error: organizationError } = await adminSupabase().from('organizations')
    .select('id,owner_user_id').eq('id', id).maybeSingle();
  if (organizationError || !organization) return NextResponse.json({ error: 'Organization not found.' }, { status: 404 });
  if (organization.owner_user_id !== ctx.user.id && !isPlatformOwner(ctx.profile)) {
    return NextResponse.json({ error: 'Only the organization owner can revoke invitations.' }, { status: 403 });
  }
  const invitationId = req.nextUrl.searchParams.get('invitation_id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(invitationId)) return NextResponse.json({ error: 'A valid invitation ID is required.' }, { status: 400 });
  const { data, error } = await adminSupabase().from('organization_invitations').delete()
    .eq('organization_id', id).eq('id', invitationId).is('accepted_at', null).select('id').maybeSingle();
  if (error) return NextResponse.json({ error: 'Invitation could not be revoked.' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'Pending invitation was not found.' }, { status: 404 });
  return NextResponse.json({ revoked: true, invitation_id: data.id });
}
