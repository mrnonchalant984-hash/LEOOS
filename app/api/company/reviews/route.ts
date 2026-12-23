import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const db = adminSupabase();
  const [research, ventures, community, communityProjects, business] = await Promise.all([
    db.from('research_submissions').select('id,title,abstract,research_area,artifact_url,methodology_url,status,submitted_at').in('status', ['submitted','in_review']).order('submitted_at', { ascending: false }).limit(100),
    db.from('venture_applications').select('id,organization_name,relationship_type,stage,summary,website_url,status,submitted_at').in('status', ['submitted','in_review']).order('submitted_at', { ascending: false }).limit(100),
    db.from('community_contributions').select('id,project_id,contributor_id,contribution_type,description,evidence_url,status,created_at').eq('status', 'submitted').order('created_at', { ascending: false }).limit(100),
    db.from('community_projects').select('id,owner_id,title,summary,project_url,repository_url,status,created_at').eq('status', 'pending_review').order('created_at', { ascending: false }).limit(100),
    db.from('business_support_requests').select('id,user_id,category,subject,message,status,created_at').in('status', ['open','in_progress']).order('created_at', { ascending: false }).limit(100),
  ]);
  const failure = [research, ventures, community, communityProjects, business].find(result => result.error);
  if (failure?.error) return json({ error: 'Review queues are unavailable until the ecosystem migration is applied.', code: 'REVIEW_SCHEMA_UNAVAILABLE' }, 503);
  return json({ research: research.data ?? [], ventures: ventures.data ?? [], community: community.data ?? [], community_projects: communityProjects.data ?? [], business: business.data ?? [] });
}

export async function PATCH(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.id !== 'string') return json({ error: 'A review record and decision are required.' }, 400);
  const kind = typeof body.kind === 'string' ? body.kind : '';
  const status = typeof body.status === 'string' ? body.status : '';
  const id = body.id;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 2000) : null;
  const db = adminSupabase();
  let result;
  if (kind === 'research' && ['in_review','accepted','rejected'].includes(status)) {
    result = await db.from('research_submissions').update({ status, reviewed_at: ['accepted','rejected'].includes(status) ? new Date().toISOString() : null, reviewed_by: owner.user.id, review_notes: notes }).eq('id', id).select('id,status').maybeSingle();
  } else if (kind === 'ventures' && ['in_review','approved','declined'].includes(status)) {
    const { data: application, error: applicationError } = await db.from('venture_applications').select('id,organization_name,relationship_type,summary,website_url').eq('id', id).maybeSingle();
    if (applicationError) return json({ error: 'The venture application could not be loaded.' }, 503);
    if (!application) return json({ error: 'Venture application not found.' }, 404);
    if (status === 'approved') {
      const { error: relationshipError } = await db.from('venture_relationships').upsert({
        venture_application_id: application.id,
        organization_name: application.organization_name,
        relationship_type: application.relationship_type,
        summary: application.summary,
        public_url: application.website_url,
        status: 'active',
        started_at: new Date().toISOString(),
      }, { onConflict: 'venture_application_id' });
      if (relationshipError) return json({ error: 'The application was not approved because its venture record could not be created.' }, 503);
    } else if (status === 'declined') {
      const { error: pauseError } = await db.from('venture_relationships').update({ status: 'paused' }).eq('venture_application_id', id);
      if (pauseError) return json({ error: 'The related venture record could not be paused.' }, 503);
    }
    result = await db.from('venture_applications').update({ status, reviewed_at: ['approved','declined'].includes(status) ? new Date().toISOString() : null, reviewed_by: owner.user.id, review_notes: notes }).eq('id', id).select('id,status').maybeSingle();
  } else if (kind === 'community_projects' && ['published','archived'].includes(status)) {
    result = await db.from('community_projects').update({ status, reviewed_at: new Date().toISOString(), reviewed_by: owner.user.id, updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'pending_review').select('id,status').maybeSingle();
  } else if (kind === 'community' && ['accepted','declined'].includes(status)) {
    result = await db.from('community_contributions').update({ status, reviewed_at: new Date().toISOString(), reviewed_by: owner.user.id, review_notes: notes }).eq('id', id).select('id,status').maybeSingle();
  } else if (kind === 'business' && ['in_progress','resolved','closed'].includes(status)) {
    result = await db.from('business_support_requests').update({ status, updated_at: new Date().toISOString(), resolved_at: status === 'resolved' ? new Date().toISOString() : null, reviewed_by: owner.user.id, review_notes: notes }).eq('id', id).select('id,status').maybeSingle();
  } else return json({ error: 'Unsupported review decision.' }, 400);
  if (result.error) return json({ error: 'The review decision could not be saved.' }, 503);
  if (!result.data) return json({ error: 'Review record not found.' }, 404);
  return json({ ok: true, record: result.data });
}
