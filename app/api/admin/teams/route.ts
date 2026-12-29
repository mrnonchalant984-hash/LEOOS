import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
import { getAgent } from '@/lib/agents/registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const db = adminSupabase();
  const { data: teams, error } = await db.from('braverton_teams').select('*').order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Team directory is unavailable.' }, { status: 503 });
  const ids = (teams || []).map(team => team.id);
  if (!ids.length) return NextResponse.json({ teams: [] }, { headers: { 'Cache-Control': 'no-store' } });
  const [members, agents, projects] = await Promise.all([
    db.from('braverton_team_members').select('team_id,user_id,member_role,responsibilities,created_at').in('team_id', ids),
    db.from('braverton_team_agents').select('team_id,agent_id,created_at').in('team_id', ids),
    db.from('braverton_team_projects').select('team_id,project_id,created_at').in('team_id', ids),
  ]);
  const memberIds = [...new Set((members.data || []).map(row => row.user_id))];
  const { data: profiles } = memberIds.length
    ? await db.from('profiles').select('id,email,full_name').in('id', memberIds)
    : { data: [] };
  const profileById = new Map((profiles || []).map(profile => [profile.id, profile]));
  return NextResponse.json({ teams: (teams || []).map(team => ({
    ...team,
    members: (members.data || []).filter(row => row.team_id === team.id).map(row => ({
      ...row,
      email: profileById.get(row.user_id)?.email || null,
      full_name: profileById.get(row.user_id)?.full_name || null,
    })),
    agents: (agents.data || []).filter(row => row.team_id === team.id),
    projects: (projects.data || []).filter(row => row.team_id === team.id),
  })) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as {
    name?: unknown; description?: unknown; country?: unknown; state?: unknown; city?: unknown;
    locationLabel?: unknown; isVirtual?: unknown; leaderId?: unknown; agentIds?: unknown;
  } | null;
  if (typeof body?.name !== 'string' || body.name.trim().length < 2 || body.name.length > 120 ||
      (body.description !== undefined && typeof body.description !== 'string') ||
      (body.isVirtual !== undefined && typeof body.isVirtual !== 'boolean') ||
      (body.agentIds !== undefined && (!Array.isArray(body.agentIds) || body.agentIds.some(id => typeof id !== 'string' || !getAgent(id))))) {
    return NextResponse.json({ error: 'Invalid team details or unregistered AI engineer.' }, { status: 400 });
  }
  const isVirtual = body.isVirtual !== false;
  const country = typeof body.country === 'string' ? body.country.trim().slice(0, 100) : null;
  const city = typeof body.city === 'string' ? body.city.trim().slice(0, 100) : null;
  if (!isVirtual && !country && !city) return NextResponse.json({ error: 'A non-virtual team requires a configured country or city. No address is inferred.' }, { status: 400 });
  const db = adminSupabase();
  const { data: team, error } = await db.from('braverton_teams').insert({
    name: body.name.trim(), description: typeof body.description === 'string' ? body.description.trim().slice(0, 3000) : '',
    country, state: typeof body.state === 'string' ? body.state.trim().slice(0, 100) : null,
    city, location_label: typeof body.locationLabel === 'string' ? body.locationLabel.trim().slice(0, 160) : null,
    is_virtual: isVirtual, created_by: owner.user.id,
  }).select('*').single();
  if (error || !team) return NextResponse.json({ error: 'Team could not be created.' }, { status: 503 });
  if (typeof body.leaderId === 'string') {
    const { data: profile } = await db.from('profiles').select('id').eq('id', body.leaderId).maybeSingle();
    if (profile) await db.from('braverton_team_members').insert({ team_id: team.id, user_id: profile.id, member_role: 'leader', added_by: owner.user.id });
  }
  if (Array.isArray(body.agentIds) && body.agentIds.length) {
    await db.from('braverton_team_agents').insert([...new Set(body.agentIds as string[])].map(agent_id => ({ team_id: team.id, agent_id, assigned_by: owner.user.id })));
  }
  return NextResponse.json({ team }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { teamId?: unknown; action?: unknown; userId?: unknown; memberEmail?: unknown; role?: unknown; responsibilities?: unknown; agentId?: unknown; projectId?: unknown; name?: unknown; description?: unknown; country?: unknown; state?: unknown; city?: unknown; locationLabel?: unknown; isVirtual?: unknown } | null;
  if (typeof body?.teamId !== 'string') return NextResponse.json({ error: 'Team ID is required.' }, { status: 400 });
  const db = adminSupabase();
  if (body.action === 'team_update') {
    const patch: Record<string, unknown> = {};
    if (typeof body.name === 'string' && body.name.trim().length >= 2) patch.name = body.name.trim().slice(0,120);
    if (typeof body.description === 'string') patch.description = body.description.trim().slice(0,3000);
    if (typeof body.country === 'string' || body.country === null) patch.country = typeof body.country === 'string' ? body.country.trim().slice(0,100) : null;
    if (typeof body.state === 'string' || body.state === null) patch.state = typeof body.state === 'string' ? body.state.trim().slice(0,100) : null;
    if (typeof body.city === 'string' || body.city === null) patch.city = typeof body.city === 'string' ? body.city.trim().slice(0,100) : null;
    if (typeof body.locationLabel === 'string' || body.locationLabel === null) patch.location_label = typeof body.locationLabel === 'string' ? body.locationLabel.trim().slice(0,160) : null;
    if (typeof body.isVirtual === 'boolean') patch.is_virtual = body.isVirtual;
    if (patch.is_virtual === false && !patch.country && !patch.city) {
      const { data: current } = await db.from('braverton_teams').select('country,city').eq('id',body.teamId).maybeSingle();
      if (!patch.country && !patch.city && !current?.country && !current?.city) return NextResponse.json({ error: 'A physical team requires a configured country or city.' }, { status: 400 });
    }
    patch.updated_at = new Date().toISOString();
    const { data, error } = await db.from('braverton_teams').update(patch).eq('id',body.teamId).select('*').maybeSingle();
    return error ? NextResponse.json({ error: 'Team could not be updated.' }, { status: 503 }) : data ? NextResponse.json({ team:data }) : NextResponse.json({ error:'Team not found.' },{status:404});
  }
  if (body.action === 'member_add' || body.action === 'member_remove') {
    let userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    if (body.action === 'member_add' && !userId && typeof body.memberEmail === 'string') {
      const email = body.memberEmail.trim().toLowerCase();
      if (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        return NextResponse.json({ error: 'Enter a valid Braverton account email.' }, { status: 400 });
      }
      const { data: profile, error: profileError } = await db.from('profiles').select('id').eq('email', email).maybeSingle();
      if (profileError) return NextResponse.json({ error: 'The account could not be verified.' }, { status: 503 });
      if (!profile) return NextResponse.json({ error: 'No Braverton account was found for this email. Ask the person to create an account first, then assign their registered email.' }, { status: 404 });
      userId = profile.id;
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return NextResponse.json({ error: body.action === 'member_remove' ? 'A valid member account is required.' : 'Enter the member account email or profile UUID.' }, { status: 400 });
    }
    if (body.action === 'member_remove') {
      const { error } = await db.from('braverton_team_members').delete().eq('team_id', body.teamId).eq('user_id', userId);
      return error ? NextResponse.json({ error: 'Member could not be removed.' }, { status: 503 }) : NextResponse.json({ ok: true });
    }
    const role = body.role === 'leader' ? 'leader' : 'member';
    if (role === 'leader') await db.from('braverton_team_members').update({ member_role: 'member' }).eq('team_id', body.teamId).eq('member_role', 'leader');
    const { error } = await db.from('braverton_team_members').upsert({
      team_id: body.teamId, user_id: userId, member_role: role,
      responsibilities: typeof body.responsibilities === 'string' ? body.responsibilities.slice(0, 2000) : '',
      added_by: owner.user.id,
    }, { onConflict: 'team_id,user_id' });
    return error ? NextResponse.json({ error: 'Member could not be assigned.' }, { status: 503 }) : NextResponse.json({ ok: true, userId });
  }
  if (body.action === 'agent_add' || body.action === 'agent_remove') {
    if (typeof body.agentId !== 'string' || !getAgent(body.agentId)) return NextResponse.json({ error: 'Unknown registered engineer.' }, { status: 400 });
    if (body.action === 'agent_remove') {
      const { error } = await db.from('braverton_team_agents').delete().eq('team_id', body.teamId).eq('agent_id', body.agentId);
      return error ? NextResponse.json({ error: 'Engineer could not be unassigned.' }, { status: 503 }) : NextResponse.json({ ok: true });
    }
    const { error } = await db.from('braverton_team_agents').upsert({ team_id: body.teamId, agent_id: body.agentId, assigned_by: owner.user.id }, { onConflict: 'team_id,agent_id' });
    return error ? NextResponse.json({ error: 'Engineer could not be assigned.' }, { status: 503 }) : NextResponse.json({ ok: true });
  }
  if (body.action === 'project_add' || body.action === 'project_remove') {
    if (typeof body.projectId !== 'string') return NextResponse.json({ error: 'Project ID is required.' }, { status: 400 });
    if (body.action === 'project_remove') {
      const { error } = await db.from('braverton_team_projects').delete().eq('team_id', body.teamId).eq('project_id', body.projectId);
      return error ? NextResponse.json({ error: 'Project could not be unassigned.' }, { status: 503 }) : NextResponse.json({ ok: true });
    }
    const { error } = await db.from('braverton_team_projects').upsert({ team_id: body.teamId, project_id: body.projectId, assigned_by: owner.user.id }, { onConflict: 'team_id,project_id' });
    return error ? NextResponse.json({ error: 'Project could not be assigned.' }, { status: 503 }) : NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Unsupported team action.' }, { status: 400 });
}
