import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function PATCH(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to manage your mentorship session.' }, 401);
  const body = await req.json().catch(() => null);
  const sessionId = typeof body?.session_id === 'string' ? body.session_id : '';
  const status = typeof body?.status === 'string' ? body.status : '';
  const notes = typeof body?.mentor_notes === 'string' ? body.mentor_notes.trim() : undefined;
  if (!sessionId || !['completed','cancelled'].includes(status) || (notes !== undefined && notes.length > 5000)) return json({ error: 'Provide a valid session update.' }, 400);
  const db = adminSupabase();
  const { data: session, error: sessionError } = await db.from('venture_mentorship_sessions').select('id,request_id,status').eq('id', sessionId).maybeSingle();
  if (sessionError) return json({ error: 'The mentorship session could not be loaded.' }, 503);
  if (!session || session.status !== 'scheduled') return json({ error: 'This session is no longer active.' }, 404);
  const { data: request, error: requestError } = await db.from('venture_mentorship_requests').select('founder_id,mentor_id').eq('id', session.request_id).maybeSingle();
  if (requestError) return json({ error: 'The mentorship request could not be loaded.' }, 503);
  if (!request || (request.founder_id !== auth.user.id && request.mentor_id !== auth.user.id)) return json({ error: 'This session is not linked to your account.' }, 403);
  const isMentor = request.mentor_id === auth.user.id;
  if (status === 'completed' && !isMentor) return json({ error: 'Only the assigned mentor can mark a session completed.' }, 403);
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (isMentor && notes !== undefined) patch.mentor_notes = notes;
  const { data, error } = await db.from('venture_mentorship_sessions').update(patch).eq('id', sessionId).eq('status', 'scheduled').select('id,status,mentor_notes').maybeSingle();
  if (error) return json({ error: 'The mentorship session could not be updated.' }, 503);
  if (!data) return json({ error: 'The session was updated by another participant. Refresh and try again.' }, 409);
  return json({ ok: true, session: data });
}
