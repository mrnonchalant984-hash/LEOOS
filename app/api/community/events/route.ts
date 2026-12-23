import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, requireOwner } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

function validPublicUrl(value: unknown): string | null | false {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048) return false;
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : false; }
  catch { return false; }
}

export async function GET(req: NextRequest) {
  try {
    const db = adminSupabase();
    const { data, error } = await db.from('community_events')
      .select('id,title,description,starts_at,ends_at,location,virtual_url,capacity,status')
      .eq('status', 'published').gte('ends_at', new Date().toISOString())
      .order('starts_at', { ascending: true }).limit(50);
    if (error) throw error;
    const events = data ?? [];
    const counts = await Promise.all(events.map(event => db.from('community_event_rsvps')
      .select('id', { count: 'exact', head: true }).eq('event_id', event.id).eq('status', 'registered')));
    const auth = await getProfile(req);
    const registrations = auth ? await db.from('community_event_rsvps').select('event_id').eq('user_id', auth.user.id).eq('status', 'registered') : { data: [] };
    if ('error' in registrations && registrations.error) throw registrations.error;
    return json({ events: events.map((event, index) => ({ ...event, registered_count: counts[index].count ?? 0 })), registered_event_ids: (registrations.data ?? []).map(row => row.event_id) });
  } catch {
    return json({ error: 'Community events are unavailable until the ecosystem database update is applied.', code: 'COMMUNITY_EVENTS_UNAVAILABLE' }, 503);
  }
}

export async function POST(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const limited = await enforceUserRateLimit(owner.user.id, 'community-event-create', 10, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'A valid event is required.' }, 400);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  const virtualUrl = validPublicUrl(body.virtual_url);
  const startsAt = typeof body.starts_at === 'string' ? new Date(body.starts_at) : new Date(NaN);
  const endsAt = typeof body.ends_at === 'string' ? new Date(body.ends_at) : new Date(NaN);
  const capacity = body.capacity === '' || body.capacity == null ? null : Number(body.capacity);
  const now = Date.now();
  if (title.length < 5 || title.length > 160 || description.length < 20 || description.length > 3000) return json({ error: 'Provide an event title and description within the stated limits.' }, 400);
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt.getTime() < now + 5 * 60_000 || endsAt <= startsAt || endsAt.getTime() - startsAt.getTime() > 7 * 24 * 60 * 60_000) return json({ error: 'Choose a future start time and a valid end time within seven days.' }, 400);
  if (!location && !virtualUrl) return json({ error: 'Provide a venue or a virtual event URL.' }, 400);
  if (virtualUrl === false) return json({ error: 'The virtual event link must be a valid HTTP or HTTPS URL.' }, 400);
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000)) return json({ error: 'Capacity must be a whole number between 1 and 10,000.' }, 400);
  const { data, error } = await adminSupabase().from('community_events').insert({
    title, description, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
    location: location || null, virtual_url: virtualUrl, capacity, created_by: owner.user.id, status: 'published',
  }).select('id,title,description,starts_at,ends_at,location,virtual_url,capacity,status').single();
  if (error) return json({ error: 'The event could not be published.', code: 'COMMUNITY_EVENT_CREATE_FAILED' }, 503);
  return json({ ok: true, event: { ...data, registered_count: 0 } }, 201);
}
