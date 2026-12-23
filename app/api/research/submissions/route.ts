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
  if (!auth) return json({ error: 'Sign in to view research submissions.' }, 401);
  const { data, error } = await adminSupabase().from('research_submissions').select('id,title,research_area,status,submitted_at,reviewed_at,review_notes').eq('user_id', auth.user.id).order('submitted_at', { ascending: false }).limit(50);
  if (error) return json({ error: 'Research submissions are unavailable until the ecosystem migration is applied.' }, 503);
  return json({ submissions: data ?? [] });
}
export async function POST(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to submit research.' }, 401);
  const limited = await enforceUserRateLimit(auth.user.id, 'research-submissions', 5, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'A valid research submission is required.' }, 400);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const abstract = typeof body.abstract === 'string' ? body.abstract.trim() : '';
  const researchArea = typeof body.research_area === 'string' ? body.research_area.trim() : '';
  const artifactUrl = safeUrl(body.artifact_url), methodologyUrl = safeUrl(body.methodology_url);
  if (title.length < 5 || title.length > 200 || abstract.length < 30 || abstract.length > 5000 || researchArea.length < 2 || researchArea.length > 120) return json({ error: 'Provide a title, research area and abstract within the stated limits.' }, 400);
  if (artifactUrl === false || methodologyUrl === false) return json({ error: 'Research links must use valid public HTTP or HTTPS URLs.' }, 400);
  const { data, error } = await adminSupabase().from('research_submissions').insert({ user_id: auth.user.id, title, abstract, research_area: researchArea, artifact_url: artifactUrl, methodology_url: methodologyUrl }).select('id,title,research_area,status,submitted_at').single();
  if (error) return json({ error: 'Your research submission could not be saved.', code: 'RESEARCH_SUBMISSION_FAILED' }, 503);
  return json({ ok: true, submission: data }, 201);
}
