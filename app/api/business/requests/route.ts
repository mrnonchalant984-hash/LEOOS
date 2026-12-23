import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const categories = ['product_support','billing','enterprise','sales','partnership','other'];
export async function GET(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to view business support requests.' }, 401);
  const { data, error } = await adminSupabase().from('business_support_requests').select('id,category,subject,status,created_at,updated_at,resolved_at,review_notes').eq('user_id', auth.user.id).order('created_at', { ascending: false }).limit(50);
  if (error) return json({ error: 'Business requests are unavailable until the ecosystem migration is applied.' }, 503);
  return json({ requests: data ?? [] });
}
export async function POST(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to contact Braverton Business.' }, 401);
  const limited = await enforceUserRateLimit(auth.user.id, 'business-requests', 10, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'A valid support request is required.' }, 400);
  const category = typeof body.category === 'string' ? body.category : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!categories.includes(category) || subject.length < 5 || subject.length > 160 || message.length < 20 || message.length > 5000) return json({ error: 'Provide a category, subject and message within the stated limits.' }, 400);
  const { data, error } = await adminSupabase().from('business_support_requests').insert({ user_id: auth.user.id, category, subject, message }).select('id,category,subject,status,created_at').single();
  if (error) return json({ error: 'Your business request could not be saved.', code: 'BUSINESS_REQUEST_FAILED' }, 503);
  return json({ ok: true, request: data }, 201);
}
