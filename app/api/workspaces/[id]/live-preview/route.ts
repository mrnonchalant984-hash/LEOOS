import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan, planAllows } from '@/lib/plan-access';
import { getProjectAccess } from '@/lib/project-access';
import { downloadWorkspaceArchive, WorkspaceSourceError } from '@/lib/workspace-source';
import {
  getCloudflareLivePreviewConfig,
  sanitizeLivePreviewArchive,
  signLivePreviewRequest,
  type LivePreviewRuntime,
} from '@/lib/cloudflare-preview/live-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
type RouteContext = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LIVE_RUNTIMES = new Set(['python', 'php', 'java', 'dotnet', 'go', 'rust']);

function previewTokenFromUrl(value: string, projectId: string) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split('/');
    return parts[1] === 'p' && parts[2] === projectId && /^[A-Za-z0-9_-]{32}$/.test(parts[3] || '') ? parts[3] : null;
  } catch { return null; }
}

function workerHeaders(config: ReturnType<typeof getCloudflareLivePreviewConfig>, method: 'POST' | 'GET' | 'DELETE', projectId: string, runtimeId: LivePreviewRuntime, revision: number, token: string, bodyHash: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  return {
    'x-braverton-runtime': runtimeId,
    'x-braverton-revision': String(revision),
    'x-braverton-preview-token': token,
    'x-braverton-timestamp': timestamp,
    'x-braverton-body-sha256': bodyHash,
    'x-braverton-signature': signLivePreviewRequest(config.secret, method, projectId, runtimeId, revision, token, timestamp, bodyHash),
  };
}

async function loadOwnedPreview(userId: string, projectId: string) {
  return adminSupabase().from('cloudflare_live_previews')
    .select('id,project_id,owner_id,runtime,revision,preview_url,status,error_code,created_at')
    .eq('project_id', projectId).eq('owner_id', userId).maybeSingle();
}

export async function POST(req: NextRequest, { params }: RouteContext) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Workspace ID is invalid.' }, { status: 400 });
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'write');
  if (!access) return NextResponse.json({ error: 'Workspace edit access is required to start a live preview.' }, { status: 403 });
  const workspaceId = access.id;

  const config = getCloudflareLivePreviewConfig();
  if (!config.enabled) return NextResponse.json({
    error: 'Persistent non-Node previews are not configured for this deployment.',
    requiredEnvironment: config.requiredEnvironment,
  }, { status: 503 });

  const db = adminSupabase();
  const { data: project, error: projectError } = await db.from('projects').select('id,type').eq('id', workspaceId).maybeSingle();
  if (projectError || !project) return NextResponse.json({ error: 'Workspace could not be loaded.' }, { status: projectError ? 503 : 404 });
  const plan = await getEffectiveUserPlan(auth.user.id, isPlatformOwner(auth.profile));
  const projectType = typeof project.type === 'string' ? project.type : '';
  const requiredFeature = projectType === 'saas' ? 'saas-builder' : projectType === 'web_app' ? 'web-app-builder' : 'website-builder';
  if (!plan.projectTypes.includes(projectType as 'website' | 'web_app' | 'saas') || !planAllows(plan, requiredFeature)) {
    return NextResponse.json({ error: 'Live previews are not included for this project type or plan.' }, { status: 403 });
  }

  try {
    const source = await downloadWorkspaceArchive(auth.user.id, workspaceId);
    const sanitized = await sanitizeLivePreviewArchive(Buffer.from(source));
    if (!sanitized.ok) return NextResponse.json({ error: sanitized.error }, { status: sanitized.status });
    const { data: sourceRecord, error: sourceError } = await db.from('project_workspace_sources')
      .select('revision').eq('project_id', workspaceId).eq('user_id', auth.user.id).maybeSingle();
    const sourceRevision = Number(sourceRecord?.revision);
    if (sourceError || !sourceRecord || !Number.isSafeInteger(sourceRevision) || sourceRevision < 1) {
      return NextResponse.json({ error: 'A persisted workspace source revision is required before starting a live preview.' }, { status: 409 });
    }
    const revision = sourceRevision;
    const token = randomBytes(24).toString('base64url');
    const workerOrigin = new URL(config.workerUrl).origin;
    const expectedPreviewUrl = workerOrigin + '/p/' + workspaceId + '/' + token + '/';
    const { error: saveError } = await db.from('cloudflare_live_previews').upsert({
      project_id: workspaceId, owner_id: auth.user.id, runtime: sanitized.runtime, revision,
      preview_url: expectedPreviewUrl, preview_token_hash: createHash('sha256').update(token).digest('hex'),
      status: 'queued', error_code: null, source_file_count: sanitized.fileCount,
      source_total_bytes: sanitized.totalBytes, updated_at: new Date().toISOString(),
    }, { onConflict: 'project_id' });
    if (saveError) return NextResponse.json({ error: 'Live preview state could not be saved.' }, { status: 503 });

    const bodyHash = createHash('sha256').update(sanitized.archive).digest('hex');
    const headers = workerHeaders(config, 'POST', workspaceId, sanitized.runtime, revision, token, bodyHash);
    const response = await fetch(config.workerUrl + '/control/projects/' + workspaceId, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/zip' },
      body: new Uint8Array(sanitized.archive), signal: AbortSignal.timeout(45_000), cache: 'no-store',
    });
    const result = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || result.preview_url !== expectedPreviewUrl) {
      await db.from('cloudflare_live_previews').update({
        status: 'failed', error_code: 'live_preview_start_failed', updated_at: new Date().toISOString(),
      }).eq('project_id', workspaceId).eq('owner_id', auth.user.id);
      return NextResponse.json({
        error: typeof result.error === 'string' ? result.error : 'Cloudflare could not start the isolated application preview.',
      }, { status: response.status >= 400 && response.status < 600 ? response.status : 502 });
    }
    const status = ['preparing', 'installing', 'starting', 'ready'].includes(String(result.status)) ? String(result.status) : 'starting';
    const { data: saved } = await db.from('cloudflare_live_previews').update({
      status, error_code: null, updated_at: new Date().toISOString(),
    }).eq('project_id', workspaceId).eq('owner_id', auth.user.id).select('id,created_at').maybeSingle();
    return NextResponse.json({
      preview: { id: saved?.id || workspaceId, status, deployment_url: expectedPreviewUrl, runtime: sanitized.runtime, revision, created_at: saved?.created_at || new Date().toISOString() },
      message: 'The isolated application container is starting. The preview URL becomes ready after dependency installation and the application health check.',
    }, { status: 202, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof WorkspaceSourceError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Live preview could not be started.' }, { status: 503 });
  }
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Workspace ID is invalid.' }, { status: 400 });
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'read');
  if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  const workspaceId = access.id;
  const { data, error } = await loadOwnedPreview(auth.user.id, workspaceId);
  if (error) return NextResponse.json({ error: 'Live preview status could not be loaded.' }, { status: 503 });
  if (!data) return NextResponse.json({ preview: null }, { headers: { 'Cache-Control': 'no-store' } });

  const config = getCloudflareLivePreviewConfig();
  const token = previewTokenFromUrl(data.preview_url, workspaceId);
  let status = data.status;
  let errorCode = data.error_code;
  if (config.enabled && token && LIVE_RUNTIMES.has(String(data.runtime))) {
    const runtimeId = data.runtime as LivePreviewRuntime;
    const bodyHash = createHash('sha256').update('').digest('hex');
    const headers = workerHeaders(config, 'GET', workspaceId, runtimeId, Number(data.revision), token, bodyHash);
    try {
      const response = await fetch(config.workerUrl + '/control/projects/' + workspaceId, {
        method: 'GET', headers, signal: AbortSignal.timeout(12_000), cache: 'no-store',
      });
      const result = await response.json().catch(() => ({})) as Record<string, unknown>;
      if (response.ok && typeof result.status === 'string') {
        status = result.status;
        errorCode = typeof result.error_code === 'string' ? result.error_code : null;
        await adminSupabase().from('cloudflare_live_previews').update({
          status, error_code: errorCode, updated_at: new Date().toISOString(),
        }).eq('project_id', workspaceId).eq('owner_id', auth.user.id);
      }
    } catch {
      // Preserve the last persisted provider status during a temporary status outage.
    }
  }
  return NextResponse.json({
    preview: { id: data.id, status, deployment_url: data.preview_url, runtime: data.runtime, revision: data.revision, error_code: errorCode, created_at: data.created_at },
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: 'Workspace ID is invalid.' }, { status: 400 });
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'write');
  if (!access) return NextResponse.json({ error: 'Workspace edit access is required to stop a live preview.' }, { status: 403 });
  const workspaceId = access.id;
  const { data, error } = await loadOwnedPreview(auth.user.id, workspaceId);
  if (error || !data) return NextResponse.json({ error: 'Live preview was not found.' }, { status: 404 });
  const config = getCloudflareLivePreviewConfig();
  const token = previewTokenFromUrl(data.preview_url, workspaceId);
  if (!config.enabled || !token || !LIVE_RUNTIMES.has(String(data.runtime))) {
    return NextResponse.json({ error: 'Live preview control is not configured.' }, { status: 503 });
  }
  const runtimeId = data.runtime as LivePreviewRuntime;
  const bodyHash = createHash('sha256').update('').digest('hex');
  const headers = workerHeaders(config, 'DELETE', workspaceId, runtimeId, Number(data.revision), token, bodyHash);
  const response = await fetch(config.workerUrl + '/control/projects/' + workspaceId, {
    method: 'DELETE', headers, signal: AbortSignal.timeout(12_000), cache: 'no-store',
  });
  if (!response.ok) return NextResponse.json({ error: 'Cloudflare could not stop the live preview.' }, { status: 502 });
  await adminSupabase().from('cloudflare_live_previews').update({
    status: 'stopped', updated_at: new Date().toISOString(),
  }).eq('project_id', workspaceId).eq('owner_id', auth.user.id);
  return NextResponse.json({ ok: true, status: 'stopped' }, { headers: { 'Cache-Control': 'private, no-store' } });
}
