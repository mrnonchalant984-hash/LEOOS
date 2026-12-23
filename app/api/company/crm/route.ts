import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const stages = ['new','qualified','proposal','negotiation','won','lost'];

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const db = adminSupabase();
  const { data: leads, error } = await db.from('business_leads').select('id,request_id,organization_name,stage,estimated_value,currency,probability,expected_close_date,owner_user_id,notes,created_at,updated_at,closed_at').order('updated_at', { ascending: false }).limit(500);
  if (error) return json({ error: 'The business pipeline is unavailable until the CRM database update is applied.' }, 503);
  const requestIds = (leads ?? []).map(lead => lead.request_id);
  const { data: requests, error: requestError } = requestIds.length
    ? await db.from('business_support_requests').select('id,category,subject,message,status,created_at').in('id', requestIds)
    : { data: [], error: null };
  if (requestError) return json({ error: 'Lead enquiry details could not be loaded.' }, 503);
  const byId = new Map((requests ?? []).map(request => [request.id, request]));
  return json({ leads: (leads ?? []).map(lead => ({ ...lead, enquiry: byId.get(lead.request_id) ?? null })) });
}

export async function PATCH(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.id !== 'string') return json({ error: 'A lead record is required.' }, 400);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.stage !== undefined) {
    if (!stages.includes(body.stage)) return json({ error: 'Choose a valid pipeline stage.' }, 400);
    patch.stage = body.stage;
    patch.closed_at = ['won','lost'].includes(body.stage) ? new Date().toISOString() : null;
  }
  if (body.estimated_value !== undefined) {
    const value = Number(body.estimated_value);
    if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000_000) return json({ error: 'Estimated value must be a non-negative amount within the supported range.' }, 400);
    patch.estimated_value = value;
  }
  if (body.currency !== undefined) {
    const currency = typeof body.currency === 'string' ? body.currency.trim().toUpperCase() : '';
    if (!/^[A-Z]{3}$/.test(currency)) return json({ error: 'Currency must be a three-letter ISO code.' }, 400);
    patch.currency = currency;
  }
  if (body.probability !== undefined) {
    const probability = Number(body.probability);
    if (!Number.isInteger(probability) || probability < 0 || probability > 100) return json({ error: 'Probability must be a whole number from 0 to 100.' }, 400);
    patch.probability = probability;
  }
  if (body.expected_close_date !== undefined) {
    if (body.expected_close_date === null || body.expected_close_date === '') patch.expected_close_date = null;
    else if (typeof body.expected_close_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.expected_close_date) || !Number.isFinite(Date.parse(body.expected_close_date))) return json({ error: 'Expected close date must use YYYY-MM-DD.' }, 400);
    else patch.expected_close_date = body.expected_close_date;
  }
  if (body.notes !== undefined) {
    if (typeof body.notes !== 'string' || body.notes.length > 5000) return json({ error: 'Internal notes must be 5,000 characters or fewer.' }, 400);
    patch.notes = body.notes.trim();
  }
  const { data, error } = await adminSupabase().from('business_leads').update(patch).eq('id', body.id)
    .select('id,organization_name,stage,estimated_value,currency,probability,expected_close_date,notes,updated_at,closed_at').maybeSingle();
  if (error) return json({ error: 'The lead could not be updated.' }, 503);
  if (!data) return json({ error: 'Lead not found.' }, 404);
  return json({ ok: true, lead: data });
}
