import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireSupportStaff } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const staff = await requireSupportStaff(req);
  if (!staff) return NextResponse.json({ error: 'Support staff authorization required.' }, { status: 403 });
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
  const ticketIds = (tickets || []).map(ticket => ticket.id);
  const [refunds, assignees] = await Promise.all([
    ticketIds.length ? db.from('support_refund_reviews').select('*').in('ticket_id',ticketIds) : Promise.resolve({data:[],error:null}),
    db.from('profiles').select('id,email,full_name,role').in('role',['owner','support_admin']).limit(100),
  ]);
  if (refunds.error) return NextResponse.json({ error: 'Refund review queue is unavailable.' }, { status: 503 });
  const counts = await Promise.all(['open','pending','in_progress','resolved','closed'].map(async value => {
    const { count } = await db.from('marketplace_support_tickets').select('id', { count: 'exact', head: true }).eq('status', value);
    return [value, count || 0] as const;
  }));
  return NextResponse.json({
    tickets: (tickets || []).map(ticket => ({ ...ticket, customer: (profiles || []).find(profile => profile.id === ticket.user_id) || null, refundReview: (refunds.data || []).find(row => row.ticket_id === ticket.id) || null })),
    supportStaff: assignees.data || [],
    counts: Object.fromEntries(counts),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const staff = await requireSupportStaff(req);
  if (!staff) return NextResponse.json({ error: 'Support staff authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { action?: unknown; ticketId?: unknown; note?: unknown } | null;
  if (body?.action !== 'internal_note' || typeof body.ticketId !== 'string' || typeof body.note !== 'string' || body.note.trim().length < 1 || body.note.length > 5000) {
    return NextResponse.json({ error: 'Invalid internal note.' }, { status: 400 });
  }
  const db = adminSupabase();
  const { error } = await db.from('support_internal_notes').insert({
    ticket_id: body.ticketId, author_id: staff.user.id, note: body.note.trim(),
  });
  return error ? NextResponse.json({ error: 'Internal note could not be saved.' }, { status: 503 }) : NextResponse.json({ saved: true }, { status: 201 });
}


export async function PATCH(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const staff = await requireSupportStaff(req);
  if (!staff) return NextResponse.json({ error: 'Support staff authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { action?: unknown; ticketId?: unknown; status?: unknown; decisionNote?: unknown } | null;
  if (body?.action !== 'refund_review' || typeof body.ticketId !== 'string' ||
      !['under_review','approved_for_manual_processing','declined'].includes(String(body.status)) ||
      (body.decisionNote !== undefined && (typeof body.decisionNote !== 'string' || body.decisionNote.length > 2000))) {
    return NextResponse.json({ error: 'Invalid refund review update.' }, { status: 400 });
  }
  const db = adminSupabase();
  const { data: review, error: lookupError } = await db.from('support_refund_reviews')
    .select('id,ticket_id,user_id,status,decision_note,reviewed_by,reviewed_at').eq('ticket_id',body.ticketId).maybeSingle();
  if (lookupError || !review) return NextResponse.json({ error: 'Refund review was not found.' }, { status: 404 });
  const nextStatus = body.status as string;
  const finalDecision = ['approved_for_manual_processing','declined'].includes(nextStatus);
  const { data, error } = await db.from('support_refund_reviews').update({
    status: nextStatus,
    decision_note: typeof body.decisionNote === 'string' ? body.decisionNote.trim().slice(0,2000) : null,
    reviewed_by: finalDecision ? staff.user.id : null,
    reviewed_at: finalDecision ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }).eq('id',review.id).select('id,ticket_id,status,decision_note,reviewed_by,reviewed_at').maybeSingle();
  if (error || !data) return NextResponse.json({ error: 'Refund review could not be updated.' }, { status: 503 });
  const { error: historyError } = await db.from('support_refund_review_events').insert({
    review_id: review.id, ticket_id: review.ticket_id, actor_id: staff.user.id,
    actor_role: 'support_admin', from_status: review.status, to_status: nextStatus,
    decision_note: typeof body.decisionNote === 'string' ? body.decisionNote.trim().slice(0,2000) : null,
  });
  if (historyError) {
    await db.from('support_refund_reviews').update({
      status: review.status, decision_note: review.decision_note,
      reviewed_by: review.reviewed_by, reviewed_at: review.reviewed_at,
      updated_at: new Date().toISOString(),
    }).eq('id',review.id);
    return NextResponse.json({ error: 'Refund review change was rolled back because its audit event could not be saved.' }, { status: 503 });
  }
  await db.from('support_notifications').insert({
    ticket_id: review.ticket_id, recipient_id: review.user_id,
    event_key: `support-refund-review:${review.id}:${Date.now()}`,
    notification_type: 'status_changed',
  });
  return NextResponse.json({ refundReview: data, payment_action_taken: false, message: 'Review status saved. No payment or refund was initiated.' });
}
