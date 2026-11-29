import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
import { getAgent } from '@/lib/agents/registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

async function recordActivity(db: ReturnType<typeof adminSupabase>, teamId: string, actorId: string, eventType: 'task_created' | 'task_updated', taskId: string, summary: string, metadata: Record<string, unknown> = {}) {
  const { error } = await db.from('braverton_team_activity').insert({
    team_id: teamId, actor_id: actorId, event_type: eventType, target_type: 'task',
    target_id: taskId, summary: summary.slice(0, 500), metadata,
  });
  if (error) console.warn('Braverton team activity could not be recorded', { eventType });
}

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner authorization required.' }, 403);
  const teamId = req.nextUrl.searchParams.get('teamId') || '';
  if (!uuid(teamId)) return json({ error: 'A valid team ID is required.' }, 400);
  const db = adminSupabase();
  const [team, tasks, activity] = await Promise.all([
    db.from('braverton_teams').select('id').eq('id', teamId).maybeSingle(),
    db.from('braverton_team_tasks').select('*').eq('team_id', teamId).order('updated_at', { ascending: false }).limit(100),
    db.from('braverton_team_activity').select('id,actor_id,event_type,target_type,target_id,summary,metadata,created_at').eq('team_id', teamId).order('created_at', { ascending: false }).limit(100),
  ]);
  if (team.error || tasks.error || activity.error) return json({ error: 'Team task reporting is temporarily unavailable.' }, 503);
  if (!team.data) return json({ error: 'Team not found.' }, 404);
  return json({ tasks: tasks.data || [], activity: activity.data || [] });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return json({ error: 'Invalid request origin.' }, 403);
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner authorization required.' }, 403);
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || !uuid(body.teamId) || typeof body.title !== 'string' || body.title.trim().length < 2 || body.title.length > 180) return json({ error: 'Valid team, task title and description are required.' }, 400);
  const db = adminSupabase();
  const { data: team } = await db.from('braverton_teams').select('id').eq('id', body.teamId).maybeSingle();
  if (!team) return json({ error: 'Team not found.' }, 404);
  const assignedUserId = uuid(body.assignedUserId) ? body.assignedUserId : null;
  const assignedAgentId = typeof body.assignedAgentId === 'string' && body.assignedAgentId ? body.assignedAgentId : null;
  if (assignedUserId && assignedAgentId) return json({ error: 'Assign a task to either a team member or an AI engineer, not both.' }, 400);
  if (assignedUserId) {
    const { data: member } = await db.from('braverton_team_members').select('user_id').eq('team_id', body.teamId).eq('user_id', assignedUserId).maybeSingle();
    if (!member) return json({ error: 'The assigned person must first be a member of this team.' }, 400);
  }
  if (assignedAgentId) {
    if (!getAgent(assignedAgentId)) return json({ error: 'Unknown registered AI engineer.' }, 400);
    const { data: agent } = await db.from('braverton_team_agents').select('agent_id').eq('team_id', body.teamId).eq('agent_id', assignedAgentId).maybeSingle();
    if (!agent) return json({ error: 'The AI engineer must first be assigned to this team.' }, 400);
  }
  const dueAt = typeof body.dueAt === 'string' && Number.isFinite(Date.parse(body.dueAt)) ? new Date(body.dueAt).toISOString() : null;
  const { data: task, error } = await db.from('braverton_team_tasks').insert({
    team_id: body.teamId, title: body.title.trim(), description: typeof body.description === 'string' ? body.description.trim().slice(0, 5000) : '',
    status: 'todo', priority: ['low','normal','high','urgent'].includes(String(body.priority)) ? body.priority : 'normal',
    assigned_user_id: assignedUserId, assigned_agent_id: assignedAgentId, due_at: dueAt, created_by: owner.user.id,
  }).select('*').single();
  if (error || !task) return json({ error: 'Team task could not be created.' }, 503);
  await recordActivity(db, body.teamId, owner.user.id, 'task_created', task.id, `Created task: ${task.title}`, { status: task.status, priority: task.priority });
  return json({ task }, 201);
}

export async function PATCH(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return json({ error: 'Invalid request origin.' }, 403);
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner authorization required.' }, 403);
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || !uuid(body.taskId)) return json({ error: 'A valid task ID is required.' }, 400);
  const db = adminSupabase();
  const { data: current } = await db.from('braverton_team_tasks').select('*').eq('id', body.taskId).maybeSingle();
  if (!current) return json({ error: 'Task not found.' }, 404);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.title === 'string' && body.title.trim().length >= 2) patch.title = body.title.trim().slice(0, 180);
  if (typeof body.description === 'string') patch.description = body.description.trim().slice(0, 5000);
  if (['todo','in_progress','blocked','done','cancelled'].includes(String(body.status))) {
    patch.status = body.status;
    patch.completed_at = body.status === 'done' ? new Date().toISOString() : null;
  }
  if (['low','normal','high','urgent'].includes(String(body.priority))) patch.priority = body.priority;
  if (body.assignedUserId === null || uuid(body.assignedUserId)) {
    if (uuid(body.assignedUserId)) {
      const { data: member } = await db.from('braverton_team_members').select('user_id').eq('team_id', current.team_id).eq('user_id', body.assignedUserId).maybeSingle();
      if (!member) return json({ error: 'The assigned person must be a member of this team.' }, 400);
    }
    patch.assigned_user_id = body.assignedUserId;
    patch.assigned_agent_id = null;
  }
  if (body.assignedAgentId === null || typeof body.assignedAgentId === 'string') {
    if (typeof body.assignedAgentId === 'string' && body.assignedAgentId) {
      if (!getAgent(body.assignedAgentId)) return json({ error: 'Unknown registered AI engineer.' }, 400);
      const { data: agent } = await db.from('braverton_team_agents').select('agent_id').eq('team_id', current.team_id).eq('agent_id', body.assignedAgentId).maybeSingle();
      if (!agent) return json({ error: 'The AI engineer must be assigned to this team first.' }, 400);
    }
    patch.assigned_agent_id = body.assignedAgentId;
    patch.assigned_user_id = null;
  }
  if (body.dueAt === null) patch.due_at = null;
  else if (typeof body.dueAt === 'string' && Number.isFinite(Date.parse(body.dueAt))) patch.due_at = new Date(body.dueAt).toISOString();
  const { data: task, error } = await db.from('braverton_team_tasks').update(patch).eq('id', body.taskId).eq('team_id', current.team_id).select('*').maybeSingle();
  if (error || !task) return json({ error: 'Team task could not be updated.' }, 503);
  await recordActivity(db, current.team_id, owner.user.id, 'task_updated', task.id, `Updated task: ${task.title}`, { status: task.status, priority: task.priority });
  return json({ task });
}
