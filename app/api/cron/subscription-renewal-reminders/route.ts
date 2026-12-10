import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { adminSupabase } from '@/lib/auth';
import { getPlanDisplayName, resolvePaidPlan } from '@/lib/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function authorized(request: NextRequest) {
  const expected = process.env.CRON_SECRET?.trim() || '';
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] || character);
}

function calendarDaysUntil(value: string, now: Date) {
  const end = new Date(value);
  const endDay = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((endDay - today) / 86_400_000);
}

function reminderCopy(daysBefore: number) {
  if (daysBefore === 7) return { subject: 'Your Braverton plan expires in 7 days', heading: 'Your plan expires in 7 days' };
  if (daysBefore === 1) return { subject: 'Your Braverton plan expires tomorrow', heading: 'Your plan expires tomorrow' };
  return { subject: 'Your Braverton plan access ends today', heading: 'Your plan access ends today' };
}

async function sendReminderEmail(input: {
  to: string;
  planName: string;
  expiryDate: string;
  daysBefore: number;
  idempotencyKey: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.CONTACT_FROM_EMAIL?.trim();
  if (!apiKey || !from) return { ok: false, status: 503, error: 'email_provider_not_configured' };

  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://leoos-omega.vercel.app';
  const pricingUrl = new URL('/pricing', siteOrigin).toString();
  const copy = reminderCopy(input.daysBefore);
  const plan = escapeHtml(input.planName);
  const expiry = escapeHtml(input.expiryDate);
  const url = escapeHtml(pricingUrl);
  const html = `<!doctype html><html><body style="margin:0;background:#090b10;color:#f4f4f5;font-family:Arial,sans-serif;padding:32px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#11151d;border:1px solid #292f3a;border-radius:18px;padding:32px"><tr><td><p style="margin:0 0 20px;color:#d6b45a;font-size:12px;font-weight:bold;letter-spacing:2px">BRAVERTON</p><h1 style="font-size:24px;line-height:1.3;margin:0 0 16px">${copy.heading}</h1><p style="font-size:15px;line-height:1.7;color:#c4c8d0">Your <strong>${plan}</strong> plan is prepaid and does not automatically renew.</p><p style="font-size:15px;line-height:1.7;color:#c4c8d0">Access end date: <strong>${expiry}</strong>.</p><p style="margin:28px 0"><a href="${url}" style="display:inline-block;background:#e5c15d;color:#111;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:10px">Renew now</a></p><p style="font-size:12px;line-height:1.6;color:#858b98">If the button does not work, open <a href="${url}" style="color:#e5c15d">${url}</a>. No payment has been taken.</p><p style="font-size:13px;color:#858b98;margin:28px 0 0">Braverton Support</p></td></tr></table></td></tr></table></body></html>`;
  const text = `Hello,\n\n${copy.heading}. Your ${input.planName} plan is prepaid and does not automatically renew.\nAccess end date: ${input.expiryDate}.\n\nRenew now: ${pricingUrl}\n\nNo payment has been taken.\n\nBraverton Support`;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify({ from, to: [input.to], subject: copy.subject, html, text }),
      signal: AbortSignal.timeout(10_000),
    });
    return { ok: response.ok, status: response.status, error: response.ok ? null : 'email_provider_rejected' };
  } catch {
    return { ok: false, status: 0, error: 'email_delivery_failed' };
  }
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized cron request.' }, { status: 401 });
  if (!process.env.RESEND_API_KEY || !process.env.CONTACT_FROM_EMAIL) {
    return NextResponse.json({ error: 'Transactional email is not configured.' }, { status: 503 });
  }

  const db = adminSupabase();
  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const rangeEnd = new Date(dayStart);
  rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 8);
  const startIso = dayStart.toISOString();
  const endIso = rangeEnd.toISOString();

  const { data: subscriptions, error } = await db.from('subscriptions')
    .select('id,user_id,plan,ends_at,current_period_end')
    .in('status', ['active', 'expired'])
    .or(`and(ends_at.gte.${startIso},ends_at.lt.${endIso}),and(ends_at.is.null,current_period_end.gte.${startIso},current_period_end.lt.${endIso})`)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) return NextResponse.json({ error: 'Upcoming plan expiries could not be loaded.' }, { status: 503 });

  const userIds = [...new Set((subscriptions || []).map(item => item.user_id).filter((id): id is string => typeof id === 'string'))];
  const { data: profiles, error: profileError } = userIds.length
    ? await db.from('profiles').select('id,email').in('id', userIds)
    : { data: [], error: null };
  if (profileError) return NextResponse.json({ error: 'Account email preferences could not be loaded.' }, { status: 503 });
  const profileById = new Map((profiles || []).map(profile => [profile.id, profile]));

  let checked = 0;
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const staleBefore = new Date(now.getTime() - 15 * 60_000).toISOString();

  for (const subscription of subscriptions || []) {
    const expiry = subscription.ends_at || subscription.current_period_end;
    if (!expiry || !Number.isFinite(new Date(expiry).getTime())) { skipped++; continue; }
    const expiryAt = new Date(expiry).toISOString();
    const daysUntil = calendarDaysUntil(expiryAt, now);
    if (daysUntil < 0 || daysUntil > 7) continue;
    const paidPlan = resolvePaidPlan(String(subscription.plan || ''));
    if (!paidPlan) { skipped++; continue; }
    const reminderDays = daysUntil > 1 ? 7 : daysUntil === 1 ? 1 : 0;
    const profile = profileById.get(subscription.user_id);
    if (!profile?.email) { skipped++; continue; }

    checked++;
    const { data: existing, error: existingError } = await db.from('subscription_reminder_deliveries')
      .select('id,status,attempts,updated_at')
      .eq('subscription_id', subscription.id)
      .eq('expiry_at', expiryAt)
      .eq('reminder_days_before', reminderDays)
      .maybeSingle();
    if (existingError) { failed++; continue; }
    if (existing?.status === 'sent') { skipped++; continue; }

    let deliveryId: string | null = null;
    if (!existing) {
      const { data: inserted, error: insertError } = await db.from('subscription_reminder_deliveries')
        .insert({ subscription_id: subscription.id, expiry_at: expiryAt, reminder_days_before: reminderDays, status: 'processing', attempts: 1, updated_at: now.toISOString() })
        .select('id').maybeSingle();
      if (insertError || !inserted) { skipped++; continue; }
      deliveryId = inserted.id;
    } else {
      if (new Date(existing.updated_at).toISOString() > staleBefore) { skipped++; continue; }
      const { data: claimed, error: claimError } = await db.from('subscription_reminder_deliveries')
        .update({ status: 'processing', attempts: Number(existing.attempts || 0) + 1, last_error: null, updated_at: now.toISOString() })
        .eq('id', existing.id).eq('status', existing.status).lt('updated_at', staleBefore)
        .select('id').maybeSingle();
      if (claimError || !claimed) { skipped++; continue; }
      deliveryId = claimed.id;
    }

    const planName = getPlanDisplayName(paidPlan);
    const expiryDate = new Date(expiry).toLocaleDateString('en-NG', { dateStyle: 'long', timeZone: 'UTC' });
    const result = await sendReminderEmail({
      to: profile.email,
      planName,
      expiryDate,
      daysBefore: reminderDays,
      idempotencyKey: `braverton-plan-reminder-${subscription.id}-${new Date(expiryAt).getTime()}-${reminderDays}`,
    });
    const update = await db.from('subscription_reminder_deliveries').update({
      status: result.ok ? 'sent' : 'failed',
      sent_at: result.ok ? now.toISOString() : null,
      last_error: result.error,
      updated_at: new Date().toISOString(),
    }).eq('id', deliveryId);
    if (!result.ok || update.error) { failed++; continue; }
    sent++;
  }

  return NextResponse.json({ checked, sent, skipped, failed, generatedAt: now.toISOString() }, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
