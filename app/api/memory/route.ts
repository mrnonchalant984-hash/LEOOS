import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const MAX_MEMORY_LENGTH = 3000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MEMORY_TYPES = new Set(['preference', 'project_fact', 'instruction']);
const normalize = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function ownedProject(db: ReturnType<typeof adminSupabase>, projectId: string, userId: string) {
  const { data, error } = await db.from('projects').select('id').eq('id', projectId).eq('user_id', userId).maybeSingle();
  if (error) throw new Error('project_lookup_failed');
  return Boolean(data);
}
function toClientMemory(row: any) {
  return { id: row.id, memory: row.content, source: row.memory_type, project_id: row.project_id, created_at: row.created_at, updated_at: row.updated_at };
}

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const db = adminSupabase();
  const { data: profile } = await db.from('profiles').select('memory_auto_capture_enabled').eq('id', ctx.user.id).maybeSingle();
  const projectId = req.nextUrl.searchParams.get('project_id');
  if (projectId && !UUID_RE.test(projectId)) return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  if (projectId) {
    try { if (!await ownedProject(db, projectId, ctx.user.id)) return NextResponse.json({ error: 'Project not found.' }, { status: 404 }); }
    catch { return NextResponse.json({ error: 'Project memory is temporarily unavailable.' }, { status: 503 }); }
  }
  let query = db.from('user_memories').select('id,content,memory_type,project_id,created_at,updated_at')
    .eq('user_id', ctx.user.id).order('updated_at', { ascending: false }).limit(200);
  query = projectId ? query.or(`project_id.is.null,project_id.eq.${projectId}`) : query.is('project_id', null);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'Saved memory could not be loaded.' }, { status: 503 });
  return NextResponse.json({ memories: (data || []).map(toClientMemory), auto_capture_enabled: profile?.memory_auto_capture_enabled === true }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const content = typeof body?.memory === 'string' ? body.memory.trim() : '';
  const projectId = typeof body?.project_id === 'string' ? body.project_id : null;
  if (projectId && !UUID_RE.test(projectId)) return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  if (!content || content.length > MAX_MEMORY_LENGTH) return NextResponse.json({ error: `Memory must contain 1–${MAX_MEMORY_LENGTH} characters.` }, { status: 400 });
  if (/\b(password|api key|secret|private key|payment card|cvv|one[- ]time code)\b/i.test(content)) return NextResponse.json({ error: 'Do not save passwords, credentials, payment details or access codes as memory.' }, { status: 400 });
  const db = adminSupabase();
  if (projectId) {
    try { if (!await ownedProject(db, projectId, ctx.user.id)) return NextResponse.json({ error: 'Project not found.' }, { status: 404 }); }
    catch { return NextResponse.json({ error: 'Project memory is temporarily unavailable.' }, { status: 503 }); }
  }
  const memoryType = MEMORY_TYPES.has(body?.memory_type) ? body.memory_type : projectId ? 'project_fact' : 'instruction';
  const contentHash = createHash('sha256').update(memoryType + '\0' + (projectId || '') + '\0' + normalize(content)).digest('hex');
  const { data: duplicate } = await db.from('user_memories').select('id,content,memory_type,project_id,created_at,updated_at')
    .eq('user_id', ctx.user.id).eq('content_hash', contentHash).maybeSingle();
  if (duplicate) return NextResponse.json({ memory: toClientMemory(duplicate), duplicate: true }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  const { data, error } = await db.from('user_memories').insert({
    user_id: ctx.user.id, project_id: projectId, memory_type: memoryType, content, content_hash: contentHash,
  }).select('id,content,memory_type,project_id,created_at,updated_at').single();
  if (error) return NextResponse.json({ error: 'Memory could not be saved.' }, { status: 503 });
  return NextResponse.json({ memory: toClientMemory(data) }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const db = adminSupabase();
  if (typeof body?.auto_capture_enabled === 'boolean') {
    const { error } = await db.from('profiles').update({ memory_auto_capture_enabled: body.auto_capture_enabled }).eq('id', ctx.user.id);
    if (error) return NextResponse.json({ error: 'Memory preference could not be updated.' }, { status: 503 });
    return NextResponse.json({ auto_capture_enabled: body.auto_capture_enabled }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const id = typeof body?.id === 'string' ? body.id : '';
  const content = typeof body?.memory === 'string' ? body.memory.trim() : '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Invalid memory ID.' }, { status: 400 });
  if (!content || content.length > MAX_MEMORY_LENGTH) return NextResponse.json({ error: `Memory must contain 1–${MAX_MEMORY_LENGTH} characters.` }, { status: 400 });
  if (/\b(password|api key|secret|private key|payment card|cvv|one[- ]time code)\b/i.test(content)) return NextResponse.json({ error: 'Do not save credentials or payment details as memory.' }, { status: 400 });
  const { data: current } = await db.from('user_memories').select('memory_type,project_id').eq('id', id).eq('user_id', ctx.user.id).maybeSingle();
  if (!current) return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
  const contentHash = createHash('sha256').update(current.memory_type + '\0' + (current.project_id || '') + '\0' + normalize(content)).digest('hex');
  const { data, error } = await db.from('user_memories').update({ content, content_hash: contentHash, updated_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', ctx.user.id).select('id,content,memory_type,project_id,created_at,updated_at').maybeSingle();
  if (error) return NextResponse.json({ error: 'Memory could not be updated.' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
  return NextResponse.json({ memory: toClientMemory(data) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const id = req.nextUrl.searchParams.get('id');
  if (!id || !UUID_RE.test(id)) return NextResponse.json({ error: 'A valid memory ID is required.' }, { status: 400 });
  const { error, count } = await adminSupabase().from('user_memories').delete({ count: 'exact' }).eq('id', id).eq('user_id', ctx.user.id);
  if (error) return NextResponse.json({ error: 'Memory could not be deleted.' }, { status: 503 });
  if (count === 0) return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
