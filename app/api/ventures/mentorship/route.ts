import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to view mentorship requests.' }, 401);
  const db = adminSupabase();
  const [founder, mentor] = await Promise.all([
    db.from('venture_mentorship_requests').select('id,venture_application_id,topic,context,desired_outcome,status,mentor_id,review_notes,created_at,updated_at').eq('founder_id', auth.user.id).order('created_at', { ascending: false }).limit(50),
    db.from('venture_mentorship_requests').select('id,venture_application_id,topic,context,desired_outcome,status,founder_id,review_notes,created_at,updated_at').eq('mentor_id', auth.user.id).in('status', ['approved','completed']).order('created_at', { ascending: false }).limit(50),
  ]);
  if (founder.error || mentor.error) return json({ error: 'Mentorship records are unavailable until the venture operations schema is applied.' }, 503);
  const ids = [...new Set([...(founder.data ?? []), ...(mentor.data ?? [])].map(item => item.id))];
  const { data: sessions, error } = ids.length
    ? await db.from('venture_mentorship_sessions').select('id,request_id,scheduled_at,duration_minutes,meeting_url,agenda,mentor_notes,status').in('request_id', ids).order('scheduled_at', { ascending: true })
    : { data: [], error: null };
  if (error) return json({ error: 'Mentorship sessions could not be loaded.' }, 503);
  const founderIds = new Set((founder.data ?? []).map(item => item.id));
  const mentorIds = new Set((mentor.data ?? []).map(item => item.id));
  return json({ founder_requests: founder.data ?? [], mentor_requests: mentor.data ?? [], sessions: (sessions ?? []).map(item => ({ ...item, can_cancel: founderIds.has(item.request_id) || mentorIds.has(item.request_id), can_manage: mentorIds.has(item.request_id) })) });
}

export async function POST(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to request venture mentorship.' }, 401);
  const limited = await enforceUserRateLimit(auth.user.id, 'venture-mentorship-request', 5, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  const topic = typeof body?.topic === 'string' ? body.topic.trim() : '';
  const context = typeof body?.context === 'string' ? body.context.trim() : '';
  const outcome = typeof body?.desired_outcome === 'string' ? body.desired_outcome.trim() : '';
  const applicationId = typeof body?.venture_application_id === 'string' ? body.venture_application_id : null;
  if (topic.length < 5 || topic.length > 160 || context.length < 30 || context.length > 3000 || outcome.length < 20 || outcome.length > 1000) return json({ error: 'Provide a topic, project context and desired outcome within the stated limits.' }, 400);
  if (applicationId) {
    const { data, error } = await adminSupabase().from('venture_applications').select('id').eq('id', applicationId).eq('applicant_id', auth.user.id).maybeSingle();
    if (error) return json({ error: 'Your venture application could not be verified.' }, 503);
    if (!data) return json({ error: 'That venture application does not belong to your account.' }, 404);
  }
  const { data, error } = await adminSupabase().from('venture_mentorship_requests').insert({
    founder_id: auth.user.id, venture_application_id: applicationId, topic, context, desired_outcome: outcome,
  }).select('id,topic,status,created_at').single();
  if (error) return json({ error: 'Your mentorship request could not be saved.', code: 'MENTORSHIP_REQUEST_FAILED' }, 503);
  return json({ ok: true, request: data }, 201);
}
