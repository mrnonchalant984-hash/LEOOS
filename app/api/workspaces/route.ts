import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan, planAllows } from '@/lib/plan-access';
import { canWriteOrganization, getOrganizationRole } from '@/lib/organization-access';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const db = adminSupabase();
  const [{ data: owned, error: ownedError }, { data: memberships, error: membershipError }, { data: ownedOrganizations, error: organizationsError }] = await Promise.all([
    db.from('projects').select('id,project_name,type,status,created_at,organization_id,user_id').eq('user_id', auth.user.id).is('organization_id', null).order('created_at', { ascending: false }).limit(30),
    db.from('organization_members').select('organization_id').eq('user_id', auth.user.id),
    db.from('organizations').select('id,owner_user_id').eq('owner_user_id', auth.user.id),
  ]);
  if (ownedError || membershipError || organizationsError) return NextResponse.json({ error: 'Project workspaces could not be loaded.' }, { status: 503 });
  const organizationIds = [...new Set([...(memberships || []).map(x => x.organization_id), ...(ownedOrganizations || []).map(x => x.id)])];
  let shared: any[] = [];
  if (organizationIds.length) {
    const { data: organizations, error: organizationsError } = await db.from('organizations')
      .select('id,owner_user_id').in('id', organizationIds);
    if (organizationsError) return NextResponse.json({ error: 'Team organizations could not be checked.' }, { status: 503 });
    const platformOwner = isPlatformOwner(auth.profile);
    const ownerIds = [...new Set((organizations || []).map(row => row.owner_user_id).filter((id): id is string => typeof id === 'string'))];
    const ownerPlans = platformOwner ? [] : await Promise.all(ownerIds.map(async id => ({ id, plan: await getEffectiveUserPlan(id, false, false) })));
    const activeOwners = platformOwner ? new Set(ownerIds) : new Set([auth.user.id, ...ownerPlans.filter(row => row.plan.key === 'team').map(row => row.id)]);
    const activeOrganizationIds = (organizations || []).filter(row => activeOwners.has(row.owner_user_id)).map(row => row.id);
    if (activeOrganizationIds.length) {
      const { data, error } = await db.from('projects').select('id,project_name,type,status,created_at,organization_id,user_id')
        .in('organization_id', activeOrganizationIds).order('created_at', { ascending: false }).limit(30);
      if (error) return NextResponse.json({ error: 'Shared team workspaces could not be loaded.' }, { status: 503 });
      shared = data || [];
    }
  }
  const byId = new Map<string, any>();
  for (const project of [...(owned || []), ...shared]) byId.set(project.id, project);
  return NextResponse.json({ data: [...byId.values()].slice(0, 30) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const organizationId = typeof body?.organization_id === 'string' ? body.organization_id : null;
  if (!name) return NextResponse.json({ error: 'Give this project workspace a name.' }, { status: 400 });
  const owner = isPlatformOwner(auth.profile);
  const plan = await getEffectiveUserPlan(auth.user.id, owner);
  if (!owner && (!plan.projectTypes.includes('web_app') || !planAllows(plan, 'web-app-builder'))) return NextResponse.json({ error: 'Project workspaces are not included in your current plan.' }, { status: 403 });
  let projectLimit = plan.limits.maxProjects;
  if (organizationId) {
    const [{ data: organization, error: organizationError }, role] = await Promise.all([
      adminSupabase().from('organizations').select('owner_user_id').eq('id', organizationId).maybeSingle(),
      getOrganizationRole(auth.user.id, organizationId),
    ]);
    if (organizationError || !organization) return NextResponse.json({ error: 'Team organization could not be verified.' }, { status: 404 });
    const organizationPlan = owner ? await getEffectiveUserPlan(auth.user.id, true, false) : await getEffectiveUserPlan(organization.owner_user_id, false, false);
    if (!owner && organizationPlan.key !== 'team') return NextResponse.json({ error: 'Shared team workspaces require the organization owner to have an active Team plan.' }, { status: 403 });
    projectLimit = organizationPlan.limits.maxProjects;
    if (!owner && !canWriteOrganization(role)) return NextResponse.json({ error: 'Team owner, admin, or developer access is required to create a shared project.' }, { status: 403 });
  }
  const db = adminSupabase();
  const { data: createdRows, error } = await db.rpc('create_project_with_limit_v2', {
    p_actor_user_id: auth.user.id,
    p_organization_id: organizationId,
    p_project_name: name,
    p_project_type: 'web_app',
    p_files: {},
    p_project_limit: owner ? 2_147_483_647 : projectLimit,
  });
  if (error) {
    const message = String(error.message || '');
    if (message.includes('project_limit_reached')) return NextResponse.json({ error: 'Your project limit has been reached.' }, { status: 409 });
    if (message.includes('organization_write_access_required')) return NextResponse.json({ error: 'Team owner, admin, or developer access is required to create a shared project.' }, { status: 403 });
    return NextResponse.json({ error: 'Project workspace could not be created safely. Confirm the Team limits migration is applied.' }, { status: 503 });
  }
  const created = Array.isArray(createdRows) ? createdRows[0] : createdRows;
  if (!created) return NextResponse.json({ error: 'Project workspace could not be created.' }, { status: 503 });
  const data = { id: created.id, project_name: created.project_name, type: created.type, status: created.status, progress: created.progress, created_at: created.created_at, organization_id: created.organization_id, user_id: created.user_id };
  return NextResponse.json({ data }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
}
