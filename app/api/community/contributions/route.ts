import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
export const runtime = 'nodejs';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function POST(req: NextRequest) {
  const context = await getProfile(req);
  if (!context) return json({ error: 'Sign in to contribute to a project.' }, 401);
  const limited = await enforceUserRateLimit(context.user.id, 'community-contributions', 5, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  const projectId = typeof body?.project_id === 'string' ? body.project_id : '';
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  const allowed = ['code','design','research','documentation','testing','mentoring','other'];
  const type = allowed.includes(body?.contribution_type) ? body.contribution_type : '';
  if (!projectId || !type || description.length < 10 || description.length > 2000) return json({ error: 'Provide a project, contribution type and a valid description.' }, 400);
  let evidenceUrl: string | null = null;
  if (body.evidence_url) { try { const url = new URL(body.evidence_url); if (!['http:','https:'].includes(url.protocol)) throw new Error(); evidenceUrl = url.toString(); } catch { return json({ error: 'Evidence must be a public HTTP or HTTPS URL.' }, 400); } }
  try {
    const db = adminSupabase();
    const { data: project } = await db.from('community_projects').select('id').eq('id',projectId).eq('status','published').maybeSingle();
    if (!project) return json({ error: 'Published project not found.' }, 404);
    const { data, error } = await db.from('community_contributions').insert({ project_id: projectId, contributor_id: context.user.id, contribution_type: type, description, evidence_url: evidenceUrl }).select('id,status,created_at').single();
    if (error) throw error;
    return json({ ok: true, contribution: data }, 201);
  } catch { return json({ error: 'Your contribution could not be submitted.', code: 'CONTRIBUTION_SAVE_FAILED' }, 503); }
}