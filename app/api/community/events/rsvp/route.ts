import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to register for this event.' }, 401);
  const limited = await enforceUserRateLimit(auth.user.id, 'community-event-rsvp', 20, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  const eventId = typeof body?.event_id === 'string' ? body.event_id : '';
  if (!eventId) return json({ error: 'An event is required.' }, 400);
  const { data, error } = await adminSupabase().rpc('register_community_event', { p_event_id: eventId, p_user_id: auth.user.id });
  if (error) return json({ error: 'Event registration is temporarily unavailable.', code: 'EVENT_RSVP_FAILED' }, 503);
  const result = Array.isArray(data) ? data[0] : data;
  if (!result?.ok) {
    const reason = result?.reason === 'full' ? 'This event has reached capacity.' : result?.reason === 'started' ? 'Registration is closed because this event has started.' : 'This event is not available for registration.';
    return json({ error: reason }, result?.reason === 'full' ? 409 : 400);
  }
  return json({ ok: true, already_registered: Boolean(result.already_registered), rsvp_id: result.rsvp_id ?? null });
}

export async function DELETE(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to manage your registration.' }, 401);
  const body = await req.json().catch(() => null);
  const eventId = typeof body?.event_id === 'string' ? body.event_id : '';
  if (!eventId) return json({ error: 'An event is required.' }, 400);
  const { data, error } = await adminSupabase().from('community_event_rsvps')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('event_id', eventId).eq('user_id', auth.user.id).eq('status', 'registered')
    .select('id').maybeSingle();
  if (error) return json({ error: 'Your registration could not be cancelled.' }, 503);
  if (!data) return json({ error: 'No active registration was found.' }, 404);
  return json({ ok: true });
}
