import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan } from '@/lib/plan-access';

async function owner(req: NextRequest, id: string) {
  const ctx = await getProfile(req); if (!ctx) return null;
  const { data } = await adminSupabase().from('organizations').select('id').eq('id', id).eq('owner_user_id', ctx.user.id).maybeSingle();
  return data ? ctx : false;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const ctx = await owner(req, id);
  if (!ctx) return NextResponse.json({ error: 'Organization owner access required.' }, { status: 403 });
  const body = await req.json().catch(() => ({})); const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''; const role = ['ADMIN', 'DEVELOPER', 'VIEWER'].includes(body.role) ? body.role : 'VIEWER';
  if (!email) return NextResponse.json({ error: 'Member email is required.' }, { status: 400 });
  const db = adminSupabase(); const { data: profile } = await db.from('profiles').select('id').eq('email', email).maybeSingle();
  if (!profile) return NextResponse.json({ error: 'No Braverton account exists for that email yet.' }, { status: 404 });
  const entitlement = await getEffectiveUserPlan(ctx.user.id, isPlatformOwner(ctx.profile));
  if (!isPlatformOwner(ctx.profile) && entitlement.key !== 'team') {
    return NextResponse.json({ error: 'Team member invitations require an active Team plan.' }, { status: 403 });
  }
  const { data: rows, error } = await db.rpc('add_team_organization_member', {
    p_organization_id: id,
    p_actor_user_id: ctx.user.id,
    p_member_user_id: profile.id,
    p_role: role,
    p_seat_limit: Math.min(entitlement.limits.seats, 2_147_483_647),
  });
  if (error) {
    const message = String(error.message || '');
    if (message.includes('team_seat_limit_reached')) return NextResponse.json({ error: `Your ${entitlement.name} plan includes ${entitlement.limits.seats} seat(s), including the owner. Upgrade to add more teammates.` }, { status: 409 });
    if (message.includes('organization_owner_required')) return NextResponse.json({ error: 'Organization owner access required.' }, { status: 403 });
    if (message.includes('organization_owner_is_already_a_seat')) return NextResponse.json({ error: 'The organization owner already occupies a seat.' }, { status: 409 });
    return NextResponse.json({ error: 'Member could not be added safely. Confirm the Team limits migration is applied.' }, { status: 503 });
  }
  const member = Array.isArray(rows) ? rows[0] : rows;
  return NextResponse.json({ member }, { status: 201 });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const ctx = await owner(req, id);
  if (!ctx) return NextResponse.json({ error: 'Organization owner access required.' }, { status: 403 });
  const userId = req.nextUrl.searchParams.get('user_id'); if (!userId || userId === ctx.user.id) return NextResponse.json({ error: 'A different member user_id is required.' }, { status: 400 });
  const { error } = await adminSupabase().from('organization_members').delete().eq('organization_id', id).eq('user_id', userId);
  if (error) return NextResponse.json({ error: 'Member could not be removed.' }, { status: 500 });
  return NextResponse.json({ removed: true });
}
