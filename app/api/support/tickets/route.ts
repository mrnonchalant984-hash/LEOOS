import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getUserFromRequest } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Sign in to view support tickets.' }, { status: 401 });
  const db = adminSupabase();
  const { data, error } = await db.from('marketplace_support_tickets')
    .select('id,ticket_reference,subject,status,category,priority,created_at,updated_at,resolved_at')
    .eq('user_id', user.id).order('created_at', { ascending: false }).limit(50);
  if (error) return NextResponse.json({ error: 'Support tickets are unavailable.' }, { status: 503 });
  const ids = (data || []).map(ticket => ticket.id);
  const { data: refunds, error: refundError } = ids.length
    ? await db.from('support_refund_reviews').select('ticket_id,requested_amount,currency,status,decision_note,created_at,updated_at').in('ticket_id',ids)
    : { data: [], error: null };
  if (refundError) return NextResponse.json({ error: 'Refund review status is unavailable.' }, { status: 503 });
  return NextResponse.json({ tickets: (data || []).map(ticket => ({ ...ticket, refundReview: (refunds || []).find(review => review.ticket_id === ticket.id) || null })) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Sign in to contact support.' }, { status: 401 });
  const limited = await enforceUserRateLimit(user.id, 'braverton-support-ticket', 5, 3600);
  if (limited) return limited;
  const body = await req.json().catch(() => null) as { subject?: unknown; message?: unknown; category?: unknown; priority?: unknown; refundAmount?: unknown; refundCurrency?: unknown; refundReason?: unknown; paymentReference?: unknown } | null;
  const categories = new Set(['general','bug','account','billing','refund','feature_request','security']);
  if (typeof body?.subject !== 'string' || body.subject.trim().length < 3 || body.subject.length > 160 ||
      typeof body.message !== 'string' || body.message.trim().length < 10 || body.message.length > 10000 ||
      (body.category !== undefined && (typeof body.category !== 'string' || !categories.has(body.category))) ||
      (body.category === 'refund' && (typeof body.refundAmount !== 'number' || !Number.isFinite(body.refundAmount) || body.refundAmount <= 0 || body.refundAmount > 100000000000 || typeof body.refundCurrency !== 'string' || !['NGN','USD','EUR','GBP'].includes(body.refundCurrency) || typeof body.refundReason !== 'string' || body.refundReason.trim().length < 10 || body.refundReason.length > 3000 || (body.paymentReference !== undefined && (typeof body.paymentReference !== 'string' || body.paymentReference.length > 160))))) {
    return NextResponse.json({ error: 'Provide a valid subject, category and message.' }, { status: 400 });
  }
  const db = adminSupabase();
  const ticketReference = `BRV-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const { data: ticket, error: ticketError } = await db.from('marketplace_support_tickets').insert({
    user_id: user.id, ticket_reference: ticketReference, subject: body.subject.trim(), message: body.message.trim(),
    category: typeof body.category === 'string' ? body.category : 'general',
    priority: 'normal',
  }).select('id,ticket_reference,subject,status,category,priority,created_at').single();
  if (ticketError || !ticket) return NextResponse.json({ error: 'Support ticket could not be saved.' }, { status: 503 });

  const eventKey = `support-ticket-created:${ticket.id}`;
  const { error: messageError } = await db.from('support_messages').insert({
    ticket_id: ticket.id, author_id: user.id, author_role: 'customer',
    body: body.message.trim(), idempotency_key: eventKey,
  });
  if (messageError) {
    // Preserve the ticket and expose the partial persistence failure; do not claim
    // the conversation is complete when the initial message failed to persist.
    return NextResponse.json({ error: 'Ticket was created, but its conversation message could not be saved.', ticket, partial: true }, { status: 503 });
  }
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (ownerEmail) {
    const { data: ownerProfile } = await db.from('profiles').select('id').eq('email', ownerEmail).eq('role', 'owner').maybeSingle();
    if (ownerProfile) await db.from('support_notifications').insert({
      ticket_id: ticket.id, recipient_id: ownerProfile.id,
      event_key: `support-ticket-created:${ticket.id}`, notification_type: 'ticket_created',
    });
  }

  let refundReview = null;
  if (body.category === 'refund') {
    const { data: review, error: refundError } = await db.from('support_refund_reviews').insert({
      ticket_id: ticket.id,
      user_id: user.id,
      requested_amount: body.refundAmount,
      currency: body.refundCurrency,
      payment_reference: typeof body.paymentReference === 'string' ? body.paymentReference.trim().slice(0,160) || null : null,
      customer_reason: (body.refundReason as string).trim(),
    }).select('id,ticket_id,requested_amount,currency,payment_reference,status,customer_reason,created_at').single();
    if (refundError || !review) {
      return NextResponse.json({ error: 'Ticket was created, but the refund review request could not be saved. Contact support with the ticket reference.', ticket, partial: true }, { status: 503 });
    }
    const { error: historyError } = await db.from('support_refund_review_events').insert({
      review_id: review.id, ticket_id: ticket.id, actor_id: user.id,
      actor_role: 'customer', from_status: null, to_status: 'requested',
      decision_note: null,
    });
    if (historyError) return NextResponse.json({ error: 'Refund review was saved, but its audit event could not be recorded. Contact support with the ticket reference.', ticket, partial: true }, { status: 503 });
    refundReview = review;
  }

  const notificationKey = `support-email:${ticket.id}`;
  const { error: eventInsertError } = await db.from('support_email_events').insert({
    ticket_id: ticket.id, event_key: notificationKey, status: 'pending', attempts: 0, next_attempt_at: new Date().toISOString(),
  });
  let emailSent = false;
  let emailStatus = eventInsertError ? 'event_record_failed' : 'pending';
  const accessKey = process.env.WEB3FORMS_ACCESS_KEY || process.env.WEB3FORMS_KEY;
  // The recipient is configured on the Web3Forms access key; the customer email is only a reply-to/contact field.
  if (!eventInsertError && accessKey) {
    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_key: accessKey, email: user.email || '',
          subject: `Braverton support ${ticket.ticket_reference || ticket.id}: ${ticket.subject}`,
          from_name: 'Braverton Support',
          message: [
            `Ticket: ${ticket.ticket_reference || ticket.id}`,
            `Customer: ${user.email || user.id}`,
            `Category: ${ticket.category}`,
            '', body.message.trim(),
            '', 'Reply to this customer inside Braverton Support; email replies are not ingested.',
          ].join('\n'),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const payload = await response.json().catch(() => null) as { success?: boolean; message?: string } | null;
      emailSent = response.ok && payload?.success === true;
      emailStatus = emailSent ? 'sent' : 'failed';
      await db.from('support_email_events').update({
        status: emailStatus, attempts: 1, provider_status_code: response.status,
        response_summary: payload?.message?.slice(0, 500) || null,
        last_error: emailSent ? null : 'Web3Forms did not confirm successful delivery.',
        next_attempt_at: emailSent ? null : new Date(Date.now() + 5 * 60_000).toISOString(),
        updated_at: new Date().toISOString(),
      }).eq('event_key', notificationKey);
    } catch {
      emailStatus = 'failed';
      await db.from('support_email_events').update({
        status: 'failed', attempts: 1, last_error: 'Web3Forms request failed or timed out.',
        next_attempt_at: new Date(Date.now() + 5 * 60_000).toISOString(), updated_at: new Date().toISOString(),
      }).eq('event_key', notificationKey);
    }
  } else if (!eventInsertError) {
    emailStatus = 'failed';
    await db.from('support_email_events').update({
      status: 'failed', attempts: 0, last_error: 'Web3Forms access key is not configured.',
      next_attempt_at: new Date(Date.now() + 15 * 60_000).toISOString(), updated_at: new Date().toISOString(),
    }).eq('event_key', notificationKey);
  }

  return NextResponse.json({
    ticket, refundReview, saved: true, initial_message_saved: true,
    notification: { provider: 'web3forms', status: emailStatus, confirmed: emailSent },
  }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
