import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const db = adminSupabase();
  const { data: memberships, error } = await db
    .from('braverton_team_members')
    .select('team_id,member_role,responsibilities,created_at')
    .eq('user_id', ctx.user.id)
    .limit(10);
  if (error) return NextResponse.json({ error: 'Your Braverton team membership could not be loaded.' }, { status: 503 });
  if (!memberships?.length) return NextResponse.json({ error: 'No active Braverton internal team membership is assigned to this account.' }, { status: 403 });
  const teamIds = [...new Set(memberships.map(item => item.team_id))];
  const [teamsResult, tasksResult] = await Promise.all([
    db.from('braverton_teams').select('id,name,description,is_virtual').in('id', teamIds),
    db.from('braverton_team_tasks')
      .select('id,team_id,title,description,status,priority,due_at,created_at,updated_at')
      .in('team_id', teamIds)
      .eq('assigned_user_id', ctx.user.id)
      .not('status', 'in', '(done,cancelled)')
      .order('updated_at', { ascending: false })
      .limit(50),
  ]);
  if (teamsResult.error || tasksResult.error) return NextResponse.json({ error: 'Your team workspace is temporarily unavailable.' }, { status: 503 });
  const teamById = new Map((teamsResult.data || []).map(team => [team.id, team]));
  const teams = memberships.map(item => {
    const team = teamById.get(item.team_id);
    return team ? {
      ...team,
      member_role: item.member_role,
      responsibilities: item.responsibilities,
      joined_at: item.created_at,
    } : null;
  }).filter(Boolean);
  return NextResponse.json({
    member: { id: ctx.user.id, name: ctx.profile.full_name || 'Braverton team member' },
    teams,
    tasks: (tasksResult.data || []).map(task => ({
      ...task,
      team_name: teamById.get(task.team_id)?.name || 'Braverton team',
    })),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
