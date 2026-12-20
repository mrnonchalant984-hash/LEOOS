import { createHmac } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { getProjectAccess } from '@/lib/project-access';
import { getCloudflarePreviewConfig } from '@/lib/cloudflare-preview/config';
import { getCloudflarePreviewWorkerName, isVerifiedCloudflareWorkerPreviewUrl } from '@/lib/cloudflare-preview/static-assets';

type RouteContext = { params: Promise<{ id: string }> };
export const runtime = 'nodejs';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;

export async function POST(req: NextRequest, { params }: RouteContext) {
  const context = await getProfile(req);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const limited = await enforceUserRateLimit(context.user.id, 'preview-data-capability', 10, 60);
  if (limited) return limited;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Workspace ID is invalid.' }, { status: 400 });
  const access = await getProjectAccess(context.user.id, context.profile, id, 'read');
  if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  const workspaceId = access.id;
  const config = getCloudflarePreviewConfig();
  const secret = process.env.CRON_SECRET?.trim();
  if (!config.enabled || !config.projectName || !secret) return NextResponse.json({ error: 'Preview data access is not configured.' }, { status: 503 });

  const db = adminSupabase();
  const { data: project, error: projectError } = await db.from('projects').select('id')
    .eq('id', workspaceId).eq('user_id', context.user.id).maybeSingle();
  if (projectError) return NextResponse.json({ error: 'Workspace ownership could not be verified.' }, { status: 503 });
  if (!project) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });

  const { data: preview, error: previewError } = await db.from('cloudflare_preview_jobs')
    .select('branch_name,deployment_url,status')
    .eq('project_id', workspaceId).eq('user_id', context.user.id).eq('status', 'deployed')
    .not('deployment_url', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (previewError) return NextResponse.json({ error: 'Preview deployment could not be verified.' }, { status: 503 });
  const workerName = getCloudflarePreviewWorkerName(config.projectName, workspaceId);
  if (!preview || typeof preview.branch_name !== 'string'
    || !isVerifiedCloudflareWorkerPreviewUrl(preview.deployment_url, workerName)) {
    return NextResponse.json({ error: 'No verified active preview deployment is available.' }, { status: 409 });
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    aud: 'braverton-preview-data', sub: context.user.id, projectId: workspaceId,
    scope: ['project_summary:read'], iat: now, exp: now + 300,
  })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return NextResponse.json({
    token: payload + '.' + signature,
    expiresInSeconds: 300,
    scope: ['project_summary:read'],
    previewOrigin: new URL(preview.deployment_url).origin,
    apiBase: new URL(`/api/workspaces/${encodeURIComponent(workspaceId)}/preview/data`, req.nextUrl.origin).toString(),
  }, { headers: { 'Cache-Control': 'no-store, private', Pragma: 'no-cache' } });
}
