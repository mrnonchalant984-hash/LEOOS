import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getUserFromRequest, requireOwner, requireSupportStaff } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function getAuthorizedTicket(req: NextRequest, ticketId: string) {
  const staff = await requireSupportStaff(req);
  const user = staff?.user || await getUserFromRequest(req);
  if (!user) return { error: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }) };
  const db = adminSupabase();
  const { data: ticket, error } = await db.from('marketplace_support_tickets')
    .select('id,user_id,status,ticket_reference,subject')
    .eq('id', ticketId).maybeSingle();
  if (error || !ticket) return { error: NextResponse.json({ error: 'Ticket not found.' }, { status: 404 }) };
  const isStaff = Boolean(staff);
  if (!isStaff && ticket.user_id !== user.id) return { error: NextResponse.json({ error: 'Ticket not found.' }, { status: 404 }) };
  return { db, ticket, user, isStaff };
}

export async function GET(req: NextRequest) {
  const ticketId = req.nextUrl.searchParams.get('ticketId') || '';
  if (!/^[0-9a-f-]{36}$/i.test(ticketId)) return NextResponse.json({ error: 'A valid ticket ID is required.' }, { status: 400 });
  const access = await getAuthorizedTicket(req, ticketId);
  if ('error' in access) return access.error;
  const { data, error } = await access.db.from('support_messages')
    .select('id,ticket_id,author_id,author_role,body,created_at')
    .eq('ticket_id', ticketId).order('created_at', { ascending: true }).limit(200);
  if (error) return NextResponse.json({ error: 'Ticket conversation is unavailable.' }, { status: 503 });
  return NextResponse.json({ messages: data || [], ticket: access.ticket }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { ticketId?: unknown; message?: unknown; idempotencyKey?: unknown } | null;
  if (typeof body?.ticketId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.ticketId) ||
      typeof body.message !== 'string' || body.message.trim().length < 1 || body.message.length > 10000) {
    return NextResponse.json({ error: 'A valid ticket and message are required.' }, { status: 400 });
  }
  const access = await getAuthorizedTicket(req, body.ticketId);
  if ('error' in access) return access.error;
  const limited = await enforceUserRateLimit(access.user.id, 'braverton-support-reply', 30, 3600);
  if (limited) return limited;
  if (access.ticket.status === 'closed') return NextResponse.json({ error: 'This ticket is closed.' }, { status: 409 });
  const key = typeof body.idempotencyKey === 'string' && /^[a-zA-Z0-9:_-]{8,120}$/.test(body.idempotencyKey)
    ? body.idempotencyKey : `support-reply:${access.user.id}:${Date.now()}:${Math.random().toString(36).slice(2,10)}`;
  const { data: message, error } = await access.db.from('support_messages').insert({
    ticket_id: access.ticket.id, author_id: access.user.id,
    author_role: access.isStaff ? 'support_admin' : 'customer',
    body: body.message.trim(), idempotency_key: key,
  }).select('id,ticket_id,author_id,author_role,body,created_at').single();
  if (error) return NextResponse.json({ error: 'Reply could not be saved.' }, { status: 503 });

  const recipientId = access.isStaff ? access.ticket.user_id : null;
  if (recipientId) {
    await access.db.from('support_notifications').insert({
      ticket_id: access.ticket.id, recipient_id: recipientId,
      event_key: `support-message:${message.id}`, notification_type: 'admin_reply',
    });
  } else if (!access.isStaff) {
    const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
    if (ownerEmail) {
      const { data: ownerProfile } = await access.db.from('profiles').select('id').eq('email', ownerEmail).eq('role', 'owner').maybeSingle();
      if (ownerProfile) await access.db.from('support_notifications').insert({
        ticket_id: access.ticket.id, recipient_id: ownerProfile.id,
        event_key: `support-message:${message.id}`, notification_type: 'customer_reply',
      });
    }
  }
  await access.db.from('marketplace_support_tickets').update({
    updated_at: new Date().toISOString(),
    ...(access.isStaff ? { staff_reply: body.message.trim(), status: 'in_progress' } : {}),
  }).eq('id', access.ticket.id);
  return NextResponse.json({ message, persisted: true, email_sent: false }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const staff = await requireSupportStaff(req);
  if (!staff) return NextResponse.json({ error: 'Support staff authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { ticketId?: unknown; status?: unknown; priority?: unknown; resolutionNote?: unknown; assignedTo?: unknown } | null;
  const statuses = new Set(['open','pending','in_progress','resolved','closed']);
  const priorities = new Set(['low','normal','high','urgent']);
  if (typeof body?.ticketId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.ticketId) ||
      (body.status !== undefined && (typeof body.status !== 'string' || !statuses.has(body.status))) ||
      (body.priority !== undefined && (typeof body.priority !== 'string' || !priorities.has(body.priority)))) {
    return NextResponse.json({ error: 'Invalid ticket update.' }, { status: 400 });
  }
  const db = adminSupabase();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const { data: current, error: currentError } = await db.from('marketplace_support_tickets')
    .select('id,user_id,status,priority,assigned_to').eq('id', body.ticketId).maybeSingle();
  if (currentError || !current) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
  if (typeof body.status === 'string') {
    patch.status = body.status;
    patch.resolved_at = body.status === 'resolved' || body.status === 'closed' ? new Date().toISOString() : null;
  }
  if (typeof body.priority === 'string') patch.priority = body.priority;
  if (typeof body.resolutionNote === 'string') patch.resolution_note = body.resolutionNote.trim().slice(0, 2000);
  if (body.assignedTo === null) patch.assigned_to = null;
  else if (typeof body.assignedTo === 'string') {
    if (!/^[0-9a-f-]{36}$/i.test(body.assignedTo)) return NextResponse.json({ error: 'A valid support assignee is required.' }, { status: 400 });
    const { data: assignee } = await db.from('profiles').select('id,role').eq('id', body.assignedTo).maybeSingle();
    if (!assignee || !['owner','support_admin'].includes(assignee.role)) return NextResponse.json({ error: 'Assignee must be a verified owner or support administrator.' }, { status: 400 });
    patch.assigned_to = assignee.id;
  }
  const { data, error } = await db.from('marketplace_support_tickets').update(patch)
    .eq('id', body.ticketId).select('id,ticket_reference,user_id,status,priority,assigned_to,resolved_at').maybeSingle();
  if (error) return NextResponse.json({ error: 'Ticket could not be updated.' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
  const notificationType = current.status !== data.status ? 'status_changed'
    : current.assigned_to !== data.assigned_to ? 'assignment_changed' : null;
  if (notificationType) {
    await db.from('support_notifications').insert({
      ticket_id: data.id, recipient_id: data.user_id,
      event_key: `support-${notificationType}:${data.id}:${Date.now()}`,
      notification_type: notificationType,
    });
  }
  return NextResponse.json({ ticket: data });
}
