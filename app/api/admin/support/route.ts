import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const status = req.nextUrl.searchParams.get('status');
  const category = req.nextUrl.searchParams.get('category');
  const priority = req.nextUrl.searchParams.get('priority');
  const query = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 100);
  const db = adminSupabase();
  let request = db.from('marketplace_support_tickets')
    .select('id,ticket_reference,user_id,subject,message,status,category,priority,assigned_to,staff_reply,resolution_note,resolved_at,created_at,updated_at')
    .order('updated_at', { ascending: false }).limit(100);
  if (status && ['open','pending','in_progress','resolved','closed'].includes(status)) request = request.eq('status', status);
  if (category && ['general','bug','account','billing','refund','feature_request','security'].includes(category)) request = request.eq('category', category);
  if (priority && ['low','normal','high','urgent'].includes(priority)) request = request.eq('priority', priority);
  if (query.length >= 2) request = request.ilike('subject', `%${query.replace(/[%_,]/g, '')}%`);
  const { data: tickets, error } = await request;
  if (error) return NextResponse.json({ error: 'Support queue is unavailable.' }, { status: 503 });
  const userIds = [...new Set((tickets || []).map(ticket => ticket.user_id).filter(Boolean))];
  const { data: profiles } = userIds.length
    ? await db.from('profiles').select('id,email,full_name').in('id', userIds)
    : { data: [] };
  const counts = await Promise.all(['open','pending','in_progress','resolved','closed'].map(async value => {
    const { count } = await db.from('marketplace_support_tickets').select('id', { count: 'exact', head: true }).eq('status', value);
    return [value, count || 0] as const;
  }));
  return NextResponse.json({
    tickets: (tickets || []).map(ticket => ({ ...ticket, customer: (profiles || []).find(profile => profile.id === ticket.user_id) || null })),
    counts: Object.fromEntries(counts),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { action?: unknown; ticketId?: unknown; note?: unknown } | null;
  if (body?.action !== 'internal_note' || typeof body.ticketId !== 'string' || typeof body.note !== 'string' || body.note.trim().length < 1 || body.note.length > 5000) {
    return NextResponse.json({ error: 'Invalid internal note.' }, { status: 400 });
  }
  const db = adminSupabase();
  const { error } = await db.from('support_internal_notes').insert({
    ticket_id: body.ticketId, author_id: owner.user.id, note: body.note.trim(),
  });
  return error ? NextResponse.json({ error: 'Internal note could not be saved.' }, { status: 503 }) : NextResponse.json({ saved: true }, { status: 201 });
}
