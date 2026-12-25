import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { generateText, getDefaultTextModel } from '@/lib/ai/provider-registry';
import { setAiContext } from '@/lib/ai/posthog-ai';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EXPLICIT_TEAM_INTENT = /\b(?:create|build|assemble|form|put together|set up)\b.{0,100}\b(?:team|group|crew|squad|specialists|bots|agents?|teammates?|workforce)\b|\b(?:i need|i want|give me)\b.{0,80}\b(?:a team|a group|specialists|multiple agents|bots working together)\b/i;
const MAX_AGENTS = 5;

type AgentDraft = { name: string; role: string; description: string; instructions: string; capabilities: string[] };
type TeamDraft = { name: string; objective: string; agents: AgentDraft[] };

function textField(source: Record<string, unknown>, keys: string[], maxLength: number) {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, maxLength);
  }
  return '';
}

function normalizeAgentDraft(value: unknown, index: number): AgentDraft {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('An agent profile was invalid.');
  const source = value as Record<string, unknown>;
  const nameCandidate = textField(source, ['name', 'agent_name', 'title'], 40);
  const name = nameCandidate.length >= 2 ? nameCandidate : `Specialist ${index + 1}`;
  const roleCandidate = textField(source, ['role', 'specialty', 'function', 'position'], 100);
  const role = roleCandidate.length >= 2 ? roleCandidate : name;
  const goal = textField(source, ['goal', 'objective', 'mission'], 1000);
  const description = textField(source, ['description', 'summary', 'purpose'], 500) || goal || `${name} is responsible for ${role.toLowerCase()} and its related team responsibilities.`;
  const instructionCandidates = ['instructions', 'system_prompt', 'systemPrompt', 'prompt', 'goal', 'objective', 'description'].map(key => textField(source, [key], 4000));
  const suppliedInstructions = instructionCandidates.find(value => value.length >= 30) || instructionCandidates.find(Boolean) || '';
  const instructions = (suppliedInstructions.length >= 30
    ? suppliedInstructions
    : `You are ${name}, the ${role} specialist. ${description} Your goal is to support the team objective with focused, accurate work; explain assumptions, verify important claims, communicate blockers clearly, and provide actionable results to Bram. Stay within the permissions and tools explicitly provided for this task.`).slice(0, 4000);
  const capabilities = Array.isArray(source.capabilities)
    ? source.capabilities.filter((item): item is string => typeof item === 'string').slice(0, 8).map(item => item.trim().slice(0, 40)).filter(Boolean)
    : [];
  return { name, role, description, instructions, capabilities };
}

function parseTeamDraft(raw: string): TeamDraft {
  const cleaned = raw.replace(/^\uFEFF/, '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  if (!Array.isArray(parsed.agents)) throw new Error('The team design was incomplete.');
  const agents = parsed.agents.slice(0, MAX_AGENTS).map(normalizeAgentDraft);
  if (agents.length < 2) throw new Error('A team needs at least two specialist agents.');
  const teamName = textField(parsed, ['name', 'team_name', 'title'], 80);
  const name = teamName.length >= 2 ? teamName : 'Specialist Team';
  const objective = textField(parsed, ['objective', 'goal', 'description', 'purpose'], 2000) || 'Coordinate the specialists to complete the user-requested objective.';
  return { name, objective, agents };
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
    ? await db.from('bram_chat_workforce_run_events').select('id,run_id,agent_id,event_type,message,payload,created_at')
      .eq('user_id', context.user.id).in('run_id', runIds).order('created_at', { ascending: true }).limit(80)
    : { data: [], error: null };
  if (eventsError) return NextResponse.json({ error: 'Saved team results could not be loaded.' }, { status: 503 });
  return NextResponse.json({
    teams: (teams || []).map(team => {
      const run = latestRuns.get(team.id);
      const teamEvents = (events || []).filter(event => event.run_id === run?.id);
      const outputs = teamEvents.filter(event => event.event_type === 'agent_completed').map(event => {
        const agent = (agents || []).find(item => item.id === event.agent_id);
        const output = event.payload && typeof event.payload === 'object' && typeof (event.payload as Record<string, unknown>).output === 'string'
          ? String((event.payload as Record<string, unknown>).output) : '';
        return agent && output ? { agent_id: agent.id, name: agent.name, role: agent.role, output, status: 'completed' as const } : null;
      }).filter(Boolean);
      return {
        ...team,
        runStatus: run?.status === 'running' ? 'working' : run?.status === 'completed' ? 'completed' : run?.status === 'failed' ? 'failed' : 'idle',
        outputs,
        events: teamEvents.map(event => ({ id: event.id, event_type: event.event_type, message: event.message, created_at: event.created_at })),
        agents: (agents || []).filter(agent => agent.team_id === team.id),
      };
    }),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}


function parseSingleAgentDraft(raw: string): AgentDraft {
  const cleaned = raw.replace(/^\uFEFF/, '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  return normalizeAgentDraft(JSON.parse(cleaned), 0);
}


async function appendWorkforceChatPair(db: ReturnType<typeof adminSupabase>, sessionId: string, userId: string, userMessage: string, assistantMessage: string) {
  const { data: chat, error: readError } = await db.from('chats_v2').select('messages')
    .eq('id', sessionId).eq('user_id', userId).maybeSingle();
  if (readError || !chat) return false;
  const history = Array.isArray(chat.messages) ? chat.messages.filter((item: unknown) => item && typeof item === 'object') : [];
  history.push({ role: 'user', content: userMessage }, { role: 'assistant', content: assistantMessage });
  const { error: writeError } = await db.from('chats_v2').update({
    messages: history.slice(-100), updated_at: new Date().toISOString(),
  }).eq('id', sessionId).eq('user_id', userId);
  return !writeError;
}

export async function POST(request: NextRequest) {
  const context = await getProfile(request);
  if (!context) return NextResponse.json({ error: 'Sign in to create a team.' }, { status: 401 });
  setAiContext({ distinctId: context.user.id });
  const body = await request.json().catch(() => null);
  const sessionId = typeof body?.session_id === 'string' ? body.session_id : null;
  if (body?.action === 'add_agent' || body?.action === 'remove_agent') {
    const teamId = typeof body.team_id === 'string' ? body.team_id : '';
    if (!sessionId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i.test(teamId)) {
      return NextResponse.json({ error: 'A valid chat session and team are required.' }, { status: 400 });
    }
    const membershipLimited = await enforceUserRateLimit(context.user.id, 'bram-chat-workforce-membership', 5, 60);
    if (membershipLimited) return membershipLimited;
    const db = adminSupabase();
    const { data: team, error: teamError } = await db.from('bram_chat_workforce_teams')
      .select('id,name,session_id,status').eq('id', teamId).eq('user_id', context.user.id).eq('session_id', sessionId).maybeSingle();
    if (teamError) return NextResponse.json({ error: 'Team ownership could not be verified.' }, { status: 503 });
    if (!team) return NextResponse.json({ error: 'Team not found in this conversation.' }, { status: 404 });
    if (team.status === 'active') return NextResponse.json({ error: 'Wait until the current team task finishes before changing its membership.' }, { status: 409 });
    const { data: currentAgents, error: listError } = await db.from('bram_chat_workforce_agents')
      .select('id,name,role,description,avatar_seed,capabilities,status')
      .eq('team_id', team.id).eq('user_id', context.user.id).order('created_at', { ascending: true });
    if (listError) return NextResponse.json({ error: 'Team members could not be loaded.' }, { status: 503 });
    if (body.action === 'remove_agent') {
      const agentId = typeof body.agent_id === 'string' ? body.agent_id : '';
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(agentId)) {
        return NextResponse.json({ error: 'Choose a valid specialist to remove.' }, { status: 400 });
      }
      if ((currentAgents || []).length <= 1) return NextResponse.json({ error: 'A team must keep at least one specialist.' }, { status: 409 });
      const target = (currentAgents || []).find(agent => agent.id === agentId);
      if (!target) return NextResponse.json({ error: 'That specialist is not part of this team.' }, { status: 404 });
      const { error: deleteError } = await db.from('bram_chat_workforce_agents').delete().eq('id', agentId).eq('team_id', team.id).eq('user_id', context.user.id);
      if (deleteError) return NextResponse.json({ error: 'The specialist could not be removed.' }, { status: 503 });
      const { data: remaining, error: remainingError } = await db.from('bram_chat_workforce_agents')
        .select('id,name,role,description,avatar_seed,capabilities,status').eq('team_id', team.id).eq('user_id', context.user.id).order('created_at', { ascending: true });
      if (remainingError) return NextResponse.json({ error: 'The updated team could not be loaded.' }, { status: 503 });
      const historySaved = await appendWorkforceChatPair(db, sessionId, context.user.id, typeof body.message === 'string' ? body.message : `Remove ${target.name} from the team.`, `Removed ${target.name} from ${team.name}.`);
      return NextResponse.json({
        team: { id: team.id, name: team.name, agents: remaining || [] }, action: 'removed', removed_agent_id: agentId,
        message: historySaved ? `Removed ${target.name} from ${team.name}.` : 'The team was updated, but this change could not be saved to conversation history.',
        history_saved: historySaved,
      });
    }
    if ((currentAgents || []).length >= MAX_AGENTS) return NextResponse.json({ error: 'A team can contain at most five specialists.' }, { status: 409 });
    const requestText = typeof body.message === 'string' ? body.message.trim() : '';
    if (!requestText || requestText.length > 3000) return NextResponse.json({ error: 'Describe the specialist you want to add.' }, { status: 400 });
    let draft: AgentDraft;
    try {
      const generated = await generateText({
        model: getDefaultTextModel(), maxOutputTokens: 900, temperature: 0.45,
        messages: [
          { role: 'system', content: 'Design exactly one additional AI specialist for an existing Braverton team. Return ONLY valid JSON with name, role, description, instructions, capabilities. Make the specialist distinct from the existing team. Do not grant tools, credentials, external-action permissions, payment, publishing, or destructive abilities. Instructions must be 30-4000 characters.' },
          { role: 'user', content: `Team: ${team.name}\nExisting members: ${(currentAgents || []).map(agent => agent.name + ' — ' + agent.role).join('; ')}\nRequested addition: ${requestText}` },
        ],
      });
      draft = parseSingleAgentDraft(generated.text);
    } catch (error) {
      console.error('Bram specialist addition failed:', error);
      return NextResponse.json({ error: 'Bram could not design the additional specialist right now.' }, { status: 503 });
    }
    const avatarSeed = `${team.id.slice(0, 8)}-${Date.now().toString(36)}`;
    const { data: added, error: insertError } = await db.from('bram_chat_workforce_agents')
      .insert({ team_id: team.id, user_id: context.user.id, ...draft, avatar_seed: avatarSeed })
      .select('id,name,role,description,avatar_seed,capabilities,status').single();
    if (insertError || !added) return NextResponse.json({ error: 'The new specialist could not be saved.' }, { status: 503 });
    const historySaved = await appendWorkforceChatPair(db, sessionId, context.user.id, requestText, `Added ${added.name} to ${team.name}.`);
    return NextResponse.json({
      team: { id: team.id, name: team.name, agents: [...(currentAgents || []), added] }, action: 'added', agent: added,
      message: historySaved ? `Added ${added.name} to ${team.name}.` : 'The team was updated, but this change could not be saved to conversation history.',
      history_saved: historySaved,
    });
  }
  const task = typeof body?.message === 'string' ? body.message.trim() : '';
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
        { role: 'system', content: 'You design a small, useful team of AI specialists for Braverton. Return ONLY valid JSON with keys name, objective, agents. Create 2-5 genuinely distinct agents based on the exact user objective; do not choose from a fixed catalog. Each agent should include name, role, description or goal, instructions or prompt, and capabilities (array of plain-language capability labels). The server normalizes aliases and supplies safe defaults for omitted secondary profile fields; return at least two agents. Keep instructions task-focused, evidence-conscious, and safe. Agents are planning/execution identities, not human employees. Do not assign unrestricted tools, credentials, payments, publishing or destructive permissions. No markdown fences.' },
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
