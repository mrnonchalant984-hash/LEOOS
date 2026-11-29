import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getUserFromRequest } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const db = adminSupabase();
  const { data, error } = await db.from('support_notifications')
    .select('id,ticket_id,notification_type,read_at,created_at')
    .eq('recipient_id', user.id).order('created_at', { ascending: false }).limit(50);
  if (error) return NextResponse.json({ error: 'Support notifications are unavailable.' }, { status: 503 });
  const ticketIds = [...new Set((data || []).map(item => item.ticket_id))];
  const { data: tickets, error: ticketError } = ticketIds.length
    ? await db.from('marketplace_support_tickets').select('id,ticket_reference,subject,status').eq('user_id', user.id).in('id', ticketIds)
    : { data: [], error: null };
  if (ticketError) return NextResponse.json({ error: 'Notification ticket details are unavailable.' }, { status: 503 });
  return NextResponse.json({
    notifications: (data || []).flatMap(item => {
      const ticket = (tickets || []).find(row => row.id === item.ticket_id);
      return ticket ? [{ ...item, ticket }] : [];
    }),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const body = await req.json().catch(() => null) as { ids?: unknown } | null;
  const db = adminSupabase();
  let update = db.from('support_notifications').update({ read_at: new Date().toISOString() }).eq('recipient_id', user.id).is('read_at', null);
  if (Array.isArray(body?.ids)) {
    const ids = body.ids.filter((id): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
    if (!ids.length) return NextResponse.json({ error: 'Provide valid notification IDs.' }, { status: 400 });
    update = update.in('id', ids);
  }
  const { error } = await update;
  return error ? NextResponse.json({ error: 'Notifications could not be marked read.' }, { status: 503 }) : NextResponse.json({ updated: true });
}
