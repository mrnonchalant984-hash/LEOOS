import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan } from '@/lib/plan-access';

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const db = adminSupabase();
  const { data, error } = await db.from('organizations')
    .select('id,name,slug,owner_user_id,created_at,organization_members(user_id,role),organization_invitations(id,email,role,expires_at,accepted_at)')
    .or(`owner_user_id.eq.${ctx.user.id},organization_members.user_id.eq.${ctx.user.id}`)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Organizations could not be loaded.' }, { status: 500 });
  const memberIds = [...new Set((data || []).flatMap(org => (org.organization_members || []).map((member: any) => member.user_id)))];
  const { data: profiles, error: profilesError } = memberIds.length
    ? await db.from('profiles').select('id,email,full_name').in('id', memberIds)
    : { data: [], error: null };
  if (profilesError) return NextResponse.json({ error: 'Team member details could not be loaded.' }, { status: 503 });
  const profileById = new Map((profiles || []).map(profile => [profile.id, profile]));
  const organizations = await Promise.all((data || []).map(async org => {
    const plan = await getEffectiveUserPlan(org.owner_user_id, org.owner_user_id === ctx.user.id && isPlatformOwner(ctx.profile), false);
    return {
      ...org,
      is_owner: org.owner_user_id === ctx.user.id,
      team_active: plan.key === 'team' || plan.owner,
      seat_limit: plan.owner ? 5 : plan.key === 'team' ? plan.limits.seats : 0,
      organization_invitations: org.owner_user_id === ctx.user.id ? (org.organization_invitations || []).filter((invitation: any) => !invitation.accepted_at && new Date(invitation.expires_at) > new Date()) : [],
      organization_members: (org.organization_members || []).map((member: any) => ({
        ...member,
        profile: profileById.get(member.user_id) || null,
      })),
    };
  }));
  return NextResponse.json({ organizations }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) : '';
  if (!name || !slug) return NextResponse.json({ error: 'A name and URL-safe slug are required.' }, { status: 400 });
  if (!isPlatformOwner(ctx.profile)) {
    const plan = await getEffectiveUserPlan(ctx.user.id, false, false);
    if (plan.key !== 'team') return NextResponse.json({ error: 'Creating a team organization requires an active Team plan.' }, { status: 403 });
  }
  const { data: rows, error } = await adminSupabase().rpc('create_team_organization', {
    p_owner_user_id: ctx.user.id,
    p_name: name,
    p_slug: slug,
  });
  if (error) {
    if (String(error.message || '').includes('team_organization_already_exists')) return NextResponse.json({ error: 'Your Team plan already has an organization. Manage its members and projects here instead.' }, { status: 409 });
    if (error.code === '23505' || String(error.message || '').includes('organizations_slug_key')) {
      return NextResponse.json({ error: 'That organization slug is already in use.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Organization and owner seat could not be created safely. Confirm the Team limits migration is applied.' }, { status: 503 });
  }
  const org = Array.isArray(rows) ? rows[0] : rows;
  return NextResponse.json({ organization: org }, { status: 201 });
}
