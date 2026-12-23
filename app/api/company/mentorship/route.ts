import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const db = adminSupabase();
  const [requests, sessions] = await Promise.all([
    db.from('venture_mentorship_requests').select('id,founder_id,venture_application_id,topic,context,desired_outcome,status,mentor_id,review_notes,created_at,updated_at').order('created_at', { ascending: false }).limit(300),
    db.from('venture_mentorship_sessions').select('id,request_id,scheduled_at,duration_minutes,meeting_url,agenda,mentor_notes,status').order('scheduled_at', { ascending: true }).limit(500),
  ]);
  if (requests.error || sessions.error) return json({ error: 'Mentorship operations are unavailable until the venture schema is applied.' }, 503);
  return json({ requests: requests.data ?? [], sessions: sessions.data ?? [] });
}

export async function POST(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const body = await req.json().catch(() => null);
  const action = typeof body?.action === 'string' ? body.action : '';
  const requestId = typeof body?.request_id === 'string' ? body.request_id : '';
  const db = adminSupabase();
  if (action === 'assign') {
    const email = typeof body.mentor_email === 'string' ? body.mentor_email.trim().toLowerCase() : '';
    if (!requestId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Provide a mentorship request and a registered mentor email.' }, 400);
    const { data: users, error: usersError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) return json({ error: 'Mentor accounts could not be verified.' }, 503);
    const mentor = users.users.find(user => user.email?.toLowerCase() === email);
    if (!mentor) return json({ error: 'No registered Braverton account matches that mentor email.' }, 404);
    const { data: request, error: requestError } = await db.from('venture_mentorship_requests').select('id,founder_id,status').eq('id', requestId).maybeSingle();
    if (requestError) return json({ error: 'Mentorship request could not be loaded.' }, 503);
    if (!request || request.status !== 'requested') return json({ error: 'Only new mentorship requests can be assigned.' }, 409);
    if (mentor.id === request.founder_id) return json({ error: 'A founder cannot mentor their own request.' }, 400);
    const { data, error } = await db.from('venture_mentorship_requests').update({ mentor_id: mentor.id, status: 'approved', reviewed_by: owner.user.id, updated_at: new Date().toISOString() }).eq('id', requestId).eq('status', 'requested').select('id,status,mentor_id').maybeSingle();
    if (error) return json({ error: 'Mentor assignment could not be saved.' }, 503);
    if (!data) return json({ error: 'The request was updated by another operator. Refresh and try again.' }, 409);
    return json({ ok: true, request: data });
  }
  if (action === 'schedule') {
    const scheduledAt = typeof body.scheduled_at === 'string' ? new Date(body.scheduled_at) : new Date(NaN);
    const duration = Number(body.duration_minutes);
    const meetingUrl = typeof body.meeting_url === 'string' ? body.meeting_url.trim() : '';
    const agenda = typeof body.agenda === 'string' ? body.agenda.trim() : '';
    let safeMeetingUrl: string | null = null;
    if (meetingUrl) { try { const url = new URL(meetingUrl); if (!['http:','https:'].includes(url.protocol)) throw new Error(); safeMeetingUrl = url.toString(); } catch { return json({ error: 'Meeting URL must be a valid HTTP or HTTPS URL.' }, 400); } }
    if (!requestId || !Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() + 5 * 60_000 || !Number.isInteger(duration) || duration < 15 || duration > 240 || agenda.length < 10 || agenda.length > 1000 || !safeMeetingUrl) return json({ error: 'Provide a future session time, 15–240 minute duration, agenda and secure meeting URL.' }, 400);
    const { data: request, error: requestError } = await db.from('venture_mentorship_requests').select('id,status,mentor_id').eq('id', requestId).maybeSingle();
    if (requestError) return json({ error: 'Mentorship request could not be loaded.' }, 503);
    if (!request || !['approved','completed'].includes(request.status) || !request.mentor_id) return json({ error: 'Assign a mentor before scheduling a session.' }, 409);
    const { data, error } = await db.from('venture_mentorship_sessions').insert({ request_id: requestId, scheduled_at: scheduledAt.toISOString(), duration_minutes: duration, meeting_url: safeMeetingUrl, agenda, created_by: owner.user.id }).select('id,request_id,scheduled_at,duration_minutes,status').single();
    if (error) return json({ error: 'Mentorship session could not be scheduled.' }, 503);
    return json({ ok: true, session: data }, 201);
  }
  return json({ error: 'Unsupported mentorship operation.' }, 400);
}

export async function PATCH(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const body = await req.json().catch(() => null);
  if (typeof body?.request_id !== 'string' || !['declined','completed'].includes(body.status)) return json({ error: 'A mentorship request and valid status are required.' }, 400);
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 2000) : null;
  const { data, error } = await adminSupabase().from('venture_mentorship_requests').update({ status: body.status, review_notes: notes, reviewed_by: owner.user.id, updated_at: new Date().toISOString() }).eq('id', body.request_id).select('id,status').maybeSingle();
  if (error) return json({ error: 'Mentorship request could not be updated.' }, 503);
  if (!data) return json({ error: 'Mentorship request not found.' }, 404);
  return json({ ok: true, request: data });
}
