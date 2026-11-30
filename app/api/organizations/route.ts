import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan } from '@/lib/plan-access';

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const db = adminSupabase();
  const { data, error } = await db.from('organizations')
    .select('id,name,slug,owner_user_id,created_at,organization_members(user_id,role)')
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
    const plan = await getEffectiveUserPlan(org.owner_user_id, false, false);
    return {
      ...org,
      is_owner: org.owner_user_id === ctx.user.id,
      team_active: plan.key === 'team',
      seat_limit: plan.key === 'team' ? plan.limits.seats : 0,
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
  const db = adminSupabase();
  const { data: org, error } = await db.from('organizations').insert({ name, slug, owner_user_id: ctx.user.id }).select('id,name,slug,owner_user_id,created_at').single();
  if (error) return NextResponse.json({ error: error.code === '23505' ? 'That organization slug is already in use.' : 'Organization could not be created.' }, { status: error.code === '23505' ? 409 : 500 });
  const { error: memberError } = await db.from('organization_members').insert({ organization_id: org.id, user_id: ctx.user.id, role: 'OWNER' });
  if (memberError) return NextResponse.json({ error: 'Organization was created but membership setup failed.' }, { status: 500 });
  return NextResponse.json({ organization: org }, { status: 201 });
}
