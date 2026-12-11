import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { generateText, getDefaultTextModel } from '@/lib/ai/provider-registry';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EXPLICIT_TEAM_INTENT = /\b(?:create|build|assemble|form|put together|set up)\b.{0,100}\b(?:team|group|crew|squad|specialists|bots|agents|teammates|workforce)\b|\b(?:i need|i want|give me)\b.{0,80}\b(?:a team|a group|specialists|multiple agents|bots working together)\b/i;
const MAX_AGENTS = 5;

type AgentDraft = { name: string; role: string; description: string; instructions: string; capabilities: string[] };
type TeamDraft = { name: string; objective: string; agents: AgentDraft[] };

function parseTeamDraft(raw: string): TeamDraft {
  const cleaned = raw.replace(/^\uFEFF/, '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  const parsed = JSON.parse(cleaned) as Partial<TeamDraft>;
  if (typeof parsed.name !== 'string' || typeof parsed.objective !== 'string' || !Array.isArray(parsed.agents)) {
    throw new Error('The team design was incomplete.');
  }
  const agents = parsed.agents.slice(0, MAX_AGENTS).map((agent, index) => {
    if (!agent || typeof agent !== 'object') throw new Error('An agent profile was invalid.');
    const name = String(agent.name || '').trim().slice(0, 40);
    const role = String(agent.role || '').trim().slice(0, 100);
    const description = String(agent.description || '').trim().slice(0, 500);
    const instructions = String(agent.instructions || '').trim().slice(0, 4000);
    if (!name || !role || !description || instructions.length < 30) throw new Error('An agent profile was missing required details.');
    return { name, role, description, instructions, capabilities: Array.isArray(agent.capabilities) ? agent.capabilities.filter((item): item is string => typeof item === 'string').slice(0, 8).map(item => item.slice(0, 40)) : [] };
  });
  if (agents.length < 2) throw new Error('A team needs at least two specialist agents.');
  return { name: parsed.name.trim().slice(0, 80), objective: parsed.objective.trim().slice(0, 2000), agents };
}


export async function GET(request: NextRequest) {
  const context = await getProfile(request);
  if (!context) return NextResponse.json({ error: 'Sign in to load your chat teams.' }, { status: 401 });
  const sessionId = request.nextUrl.searchParams.get('session_id');
  if (!sessionId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
    return NextResponse.json({ error: 'A valid chat session is required.' }, { status: 400 });
  }
  const db = adminSupabase();
  const { data: teams, error } = await db.from('bram_chat_workforce_teams')
    .select('id,name,objective,status,created_at')
    .eq('user_id', context.user.id).eq('session_id', sessionId)
    .neq('status', 'archived').order('created_at', { ascending: true }).limit(12);
  if (error) return NextResponse.json({ error: 'Saved chat teams could not be loaded.' }, { status: 503 });
  const ids = (teams || []).map(team => team.id);
  const { data: agents, error: agentsError } = ids.length
    ? await db.from('bram_chat_workforce_agents').select('id,team_id,name,role,description,avatar_seed,capabilities,status').eq('user_id', context.user.id).in('team_id', ids).order('created_at', { ascending: true })
    : { data: [], error: null };
  if (agentsError) return NextResponse.json({ error: 'Saved specialist profiles could not be loaded.' }, { status: 503 });
  const { data: runs, error: runsError } = ids.length
    ? await db.from('bram_chat_workforce_runs').select('id,team_id,status,summary,created_at')
      .eq('user_id', context.user.id).in('team_id', ids).order('created_at', { ascending: false }).limit(ids.length * 3)
    : { data: [], error: null };
  if (runsError) return NextResponse.json({ error: 'Saved team execution history could not be loaded.' }, { status: 503 });
  const latestRuns = new Map<string, { id: string; team_id: string; status: string; summary: string | null; created_at: string }>();
  for (const run of runs || []) if (!latestRuns.has(run.team_id)) latestRuns.set(run.team_id, run);
  const runIds = [...latestRuns.values()].map(run => run.id);
  const { data: events, error: eventsError } = runIds.length
    ? await db.from('bram_chat_workforce_run_events').select('run_id,agent_id,event_type,payload')
      .eq('user_id', context.user.id).in('run_id', runIds).eq('event_type', 'agent_completed').limit(40)
    : { data: [], error: null };
  if (eventsError) return NextResponse.json({ error: 'Saved team results could not be loaded.' }, { status: 503 });
  return NextResponse.json({
    teams: (teams || []).map(team => {
      const run = latestRuns.get(team.id);
      const outputs = (events || []).filter(event => event.run_id === run?.id).map(event => {
        const agent = (agents || []).find(item => item.id === event.agent_id);
        const output = event.payload && typeof event.payload === 'object' && typeof (event.payload as Record<string, unknown>).output === 'string'
          ? String((event.payload as Record<string, unknown>).output) : '';
        return agent && output ? { agent_id: agent.id, name: agent.name, role: agent.role, output, status: 'completed' as const } : null;
      }).filter(Boolean);
      return {
        ...team,
        runStatus: run?.status === 'running' ? 'working' : run?.status === 'completed' ? 'completed' : run?.status === 'failed' ? 'failed' : 'idle',
        outputs,
        agents: (agents || []).filter(agent => agent.team_id === team.id),
      };
    }),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  const context = await getProfile(request);
  if (!context) return NextResponse.json({ error: 'Sign in to create a team.' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const task = typeof body?.message === 'string' ? body.message.trim() : '';
  const sessionId = typeof body?.session_id === 'string' ? body.session_id : null;
  if (!task || task.length > 8000) return NextResponse.json({ error: 'A team request between 1 and 8,000 characters is required.' }, { status: 400 });
  if (!EXPLICIT_TEAM_INTENT.test(task)) return NextResponse.json({ error: 'A team is created only when you explicitly ask Bram to create or assemble one.' }, { status: 409 });
  if (sessionId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) return NextResponse.json({ error: 'Invalid chat session.' }, { status: 400 });
  const limited = await enforceUserRateLimit(context.user.id, 'bram-chat-workforce-create', 5, 60);
  if (limited) return limited;

  const db = adminSupabase();
  let sessionExists = false;
  let existingMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  if (sessionId) {
    const { data: session, error } = await db.from('chats_v2').select('id,messages').eq('id', sessionId).eq('user_id', context.user.id).maybeSingle();
    if (error) return NextResponse.json({ error: 'Chat ownership could not be verified.' }, { status: 503 });
    sessionExists = Boolean(session);
    existingMessages = Array.isArray(session?.messages) ? session.messages.filter((item: unknown): item is { role: 'user' | 'assistant'; content: string } =>
      Boolean(item && typeof item === 'object' && ['user','assistant'].includes(String((item as {role?:unknown}).role)) && typeof (item as {content?:unknown}).content === 'string'),
    ).slice(-80) : [];
  }

  try {
    const generated = await generateText({
      model: getDefaultTextModel(),
      maxOutputTokens: 2400,
      temperature: 0.55,
      messages: [
        { role: 'system', content: 'You design a small, useful team of AI specialists for Braverton. Return ONLY valid JSON with keys name, objective, agents. Create 2-5 genuinely distinct agents based on the exact user objective; do not choose from a fixed catalog. Each agent needs name, role, description, detailed instructions (30-4000 chars), and capabilities (array of plain-language capability labels). Keep instructions task-focused, evidence-conscious, and safe. Agents are planning/execution identities, not human employees. Do not assign unrestricted tools, credentials, payments, publishing or destructive permissions. No markdown fences.' },
        { role: 'user', content: task },
      ],
    });
    const draft = parseTeamDraft(generated.text);
    // The team references its chat session, so create the owner-scoped chat shell first
    // when this is the first message in a new conversation.
    if (sessionId && !sessionExists) {
      const shell = await db.from('chats_v2').insert({
        id: sessionId, user_id: context.user.id, title: task.slice(0, 60), messages: [], updated_at: new Date().toISOString(),
      });
      if (shell.error) throw new Error('The chat session could not be initialized; no team was created.');
      sessionExists = true;
    }
    const { data: team, error: teamError } = await db.from('bram_chat_workforce_teams').insert({
      user_id: context.user.id, session_id: sessionId, name: draft.name, objective: draft.objective, status: 'ready',
    }).select('id,name,objective,status,created_at').single();
    if (teamError || !team) throw new Error('The team record could not be saved.');
    const agentRows = draft.agents.map((agent, index) => ({
      team_id: team.id, user_id: context.user.id, ...agent,
      avatar_seed: `${team.id.slice(0, 8)}-${index}-${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    }));
    const { data: agents, error: agentError } = await db.from('bram_chat_workforce_agents')
      .insert(agentRows).select('id,name,role,description,avatar_seed,capabilities,status');
    if (agentError || !agents || agents.length !== agentRows.length) {
      await db.from('bram_chat_workforce_teams').delete().eq('id', team.id).eq('user_id', context.user.id);
      throw new Error('The specialist profiles could not be saved; the incomplete team was rolled back.');
    }
    const assistantMessage = `I've assembled ${agents.length} specialists for this objective. Their profiles are saved to this conversation, and I will coordinate their work.`;
    if (sessionId) {
      const history = [...existingMessages, { role: 'user' as const, content: task }, { role: 'assistant' as const, content: assistantMessage }].slice(-100);
      const write = sessionExists
        ? await db.from('chats_v2').update({ messages: history, updated_at: new Date().toISOString() }).eq('id', sessionId).eq('user_id', context.user.id)
        : await db.from('chats_v2').insert({ id: sessionId, user_id: context.user.id, title: task.slice(0, 60), messages: history, updated_at: new Date().toISOString() });
      if (write.error) {
        await db.from('bram_chat_workforce_teams').delete().eq('id', team.id).eq('user_id', context.user.id);
        throw new Error('The team was generated but could not be saved to this conversation. The incomplete team was rolled back.');
      }
    }
    return NextResponse.json({ team: { ...team, agents }, message: assistantMessage });
  } catch (error) {
    console.error('Bram chat workforce creation failed:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'The team could not be created.' }, { status: 503 });
  }
}
