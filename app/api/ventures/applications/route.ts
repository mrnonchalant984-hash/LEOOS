import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
function safeUrl(value: unknown) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048) return false;
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : false; } catch { return false; }
}
export async function GET(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to view venture applications.' }, 401);
  const { data, error } = await adminSupabase().from('venture_applications').select('id,organization_name,relationship_type,stage,status,submitted_at,reviewed_at,review_notes').eq('applicant_id', auth.user.id).order('submitted_at', { ascending: false }).limit(50);
  if (error) return json({ error: 'Venture applications are unavailable until the ecosystem migration is applied.' }, 503);
  return json({ applications: data ?? [] });
}
export async function POST(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to apply to Braverton Ventures.' }, 401);
  const limited = await enforceUserRateLimit(auth.user.id, 'venture-applications', 5, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'A valid application is required.' }, 400);
  const organization = typeof body.organization_name === 'string' ? body.organization_name.trim() : '';
  const type = typeof body.relationship_type === 'string' ? body.relationship_type : '';
  const stage = typeof body.stage === 'string' ? body.stage.trim() : '';
  const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
  const websiteUrl = safeUrl(body.website_url);
  if (organization.length < 2 || organization.length > 180 || !['startup_support','partnership','investment','incubation'].includes(type) || stage.length < 2 || stage.length > 80 || summary.length < 30 || summary.length > 3000) return json({ error: 'Provide a valid organisation, application type, stage and summary.' }, 400);
  if (websiteUrl === false) return json({ error: 'Website must be a valid public HTTP or HTTPS URL.' }, 400);
  const { data, error } = await adminSupabase().from('venture_applications').insert({ applicant_id: auth.user.id, organization_name: organization, relationship_type: type, stage, summary, website_url: websiteUrl }).select('id,organization_name,relationship_type,stage,status,submitted_at').single();
  if (error) return json({ error: 'Your venture application could not be saved.', code: 'VENTURE_APPLICATION_FAILED' }, 503);
  return json({ ok: true, application: data }, 201);
}
