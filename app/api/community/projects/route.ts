import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
function publicUrl(value: unknown) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048) return false;
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : false; } catch { return false; }
}
export async function GET(req: NextRequest) {
  try {
    const { data, error } = await adminSupabase().from('community_projects').select('id,title,summary,project_url,repository_url,status,created_at').eq('status','published').order('created_at',{ascending:false}).limit(60);
    if (error) throw error;
    const auth = await getProfile(req);
    const ownResult = auth ? await adminSupabase().from('community_projects').select('id,title,summary,project_url,repository_url,status,created_at').eq('owner_id', auth.user.id).in('status', ['pending_review','published']).order('created_at', { ascending: false }).limit(60) : { data: [], error: null };
    if (ownResult.error) throw ownResult.error;
    const projects = new Map([...(data ?? []), ...(ownResult.data ?? [])].map(project => [project.id, project]));
    return json({ projects: [...projects.values()] });
  } catch { return json({ error: 'Community project listings are unavailable until the ecosystem migration is applied.', code: 'COMMUNITY_SCHEMA_UNAVAILABLE' }, 503); }
}
export async function POST(req: NextRequest) {
  const context = await getProfile(req);
  if (!context) return json({ error: 'Sign in to share a community project.' }, 401);
  const limited = await enforceUserRateLimit(context.user.id, 'community-projects', 5, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'A valid project is required.' }, 400);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
  const projectUrl = publicUrl(body.project_url), repositoryUrl = publicUrl(body.repository_url);
  if (title.length < 3 || title.length > 120 || summary.length < 20 || summary.length > 2000) return json({ error: 'Provide a project title and a summary within the documented limits.' }, 400);
  if (projectUrl === false || repositoryUrl === false) return json({ error: 'Project links must be valid public HTTP or HTTPS URLs.' }, 400);
  try {
    const { data, error } = await adminSupabase().from('community_projects').insert({ owner_id: context.user.id, title, summary, project_url: projectUrl, repository_url: repositoryUrl, status: 'pending_review' }).select('id,title,summary,project_url,repository_url,status,created_at').single();
    if (error) throw error;
    return json({ ok: true, project: data, message: 'Project submitted for moderation.' }, 201);
  } catch { return json({ error: 'Your project could not be published.', code: 'COMMUNITY_PUBLISH_FAILED' }, 503); }
}