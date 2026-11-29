import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const authorization = req.headers.get('authorization') || '';
  if (!secret || authorization !== `Bearer ${secret}`) return NextResponse.json({ error: 'Cron authorization required.' }, { status: 401 });
  const accessKey = process.env.WEB3FORMS_ACCESS_KEY || process.env.WEB3FORMS_KEY;
  if (!accessKey) return NextResponse.json({ processed: 0, configured: false, message: 'Web3Forms is not configured; no retry was attempted.' }, { status: 503 });
  const db = adminSupabase();
  const now = new Date().toISOString();
  const { data: events, error } = await db.from('support_email_events')
    .select('id,ticket_id,event_key,attempts')
    .in('status', ['pending','failed']).lte('next_attempt_at', now).lt('attempts', 5)
    .order('next_attempt_at', { ascending: true }).limit(20);
  if (error) return NextResponse.json({ error: 'Support email retry queue could not be loaded.' }, { status: 503 });
  if (!events?.length) return NextResponse.json({ processed: 0, sent: 0, failed: 0 });
  const ticketIds = [...new Set(events.map(event => event.ticket_id))];
  const { data: tickets, error: ticketError } = await db.from('marketplace_support_tickets')
    .select('id,user_id,ticket_reference,subject,category,message').in('id', ticketIds);
  if (ticketError) return NextResponse.json({ error: 'Support ticket context could not be loaded.' }, { status: 503 });
  const userIds = [...new Set((tickets || []).map(ticket => ticket.user_id))];
  const { data: profiles, error: profileError } = await db.from('profiles').select('id,email').in('id', userIds);
  if (profileError) return NextResponse.json({ error: 'Support customer contact data could not be loaded.' }, { status: 503 });
  let sent = 0, failed = 0;
  for (const event of events) {
    const ticket = (tickets || []).find(row => row.id === event.ticket_id);
    if (!ticket) continue;
    const profile = (profiles || []).find(row => row.id === ticket.user_id);
    const attempt = Number(event.attempts || 0) + 1;
    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_key: accessKey, email: profile?.email || '',
          subject: `Braverton support ${ticket.ticket_reference || ticket.id}: ${ticket.subject}`,
          from_name: 'Braverton Support',
          message: [`Ticket: ${ticket.ticket_reference || ticket.id}`, `Customer: ${profile?.email || ticket.user_id}`, `Category: ${ticket.category}`, '', ticket.message, '', 'Reply to this customer inside Braverton Support; email replies are not ingested.'].join('\\n'),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const payload = await response.json().catch(() => null) as { success?: boolean; message?: string } | null;
      const ok = response.ok && payload?.success === true;
      const delayMs = Math.min(6 * 60 * 60_000, 5 * 60_000 * (2 ** Math.max(0, attempt - 1)));
      const update = await db.from('support_email_events').update({
        status: ok ? 'sent' : 'failed', attempts: attempt, provider_status_code: response.status,
        response_summary: payload?.message?.slice(0, 500) || null,
        last_error: ok ? null : 'Web3Forms did not confirm successful delivery.',
        next_attempt_at: ok || attempt >= 5 ? null : new Date(Date.now() + delayMs).toISOString(),
        updated_at: new Date().toISOString(),
      }).eq('id', event.id).eq('attempts', event.attempts);
      if (update.error) { failed += 1; continue; }
      if (ok) sent += 1; else failed += 1;
    } catch {
      const delayMs = Math.min(6 * 60 * 60_000, 5 * 60_000 * (2 ** Math.max(0, attempt - 1)));
      await db.from('support_email_events').update({
        status: 'failed', attempts: attempt, last_error: 'Web3Forms request failed or timed out.',
        next_attempt_at: attempt >= 5 ? null : new Date(Date.now() + delayMs).toISOString(),
        updated_at: new Date().toISOString(),
      }).eq('id', event.id).eq('attempts', event.attempts);
      failed += 1;
    }
  }
  return NextResponse.json({ processed: events.length, sent, failed, maxAttempts: 5 });
}
