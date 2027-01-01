import { NextRequest, NextResponse } from 'next/server';
import { getGitHubAppInstallationToken } from '@/lib/mcp/github-app-auth';
import JSZip from 'jszip';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan, planAllows } from '@/lib/plan-access';
import { getProjectAccess } from '@/lib/project-access';
import { downloadWorkspaceArchive, mergeWorkspaceFiles, WorkspaceSourceError } from '@/lib/workspace-source';
import { getCloudflarePreviewConfig } from '@/lib/cloudflare-preview/config';
import { detectLivePreviewRuntime } from '@/lib/cloudflare-preview/live-runtime';
import { createInstantReactPreviewFiles } from '@/lib/cloudflare-preview/react-preview';
import {
  MAX_CLOUDFLARE_PREVIEW_FILE_BYTES,
  MAX_CLOUDFLARE_PREVIEW_FILES,
  MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES,
  ensureNextJsPreviewScaffold,
  recoverHtmlPreviewEntry,
  validateCloudflareWorkerPreviewFiles,
} from '@/lib/cloudflare-preview/static-assets';

type RouteContext = { params: Promise<{ id: string }> };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function resolvePreviewSource(userId: string, projectId: string, fallback: unknown) {
  try {
    const archive = await downloadWorkspaceArchive(userId, projectId);
    const zip = await JSZip.loadAsync(archive, { checkCRC32: true, createFolders: false });
    const entries = (Object.values(zip.files) as any[]).filter(entry => !entry.dir);
    const projectEntries = entries.filter(entry => !['README.md', '.env.example'].includes(String(entry.name || '')));
    const rootNames = [...new Set(projectEntries.map(entry => String(entry.name || '').split('/')[0]).filter(Boolean))];
    const candidateRoot = rootNames.length === 1 ? rootNames[0] : '';
    const hasProjectRoot = candidateRoot && projectEntries.some(entry => {
      const name = String(entry.name || '');
      return name === `${candidateRoot}/package.json` || name === `${candidateRoot}/index.html`
        || name === `${candidateRoot}/app/page.tsx` || name === `${candidateRoot}/src/app/page.tsx`
        || ['page.tsx','page.jsx','page.js','App.tsx','App.jsx','App.js'].some(file => name === `${candidateRoot}/${file}`)
        || name === `${candidateRoot}/pages/index.tsx` || name === `${candidateRoot}/src/pages/index.tsx`;
    });
    const wrapper = hasProjectRoot && projectEntries.every(entry => String(entry.name || '').startsWith(candidateRoot + '/')) ? candidateRoot : '';
    const files: Record<string, string> = {};
    for (const entry of entries) {
      const rawPath = String(entry.name || '');
      const path = wrapper ? rawPath.slice(wrapper.length + 1) : rawPath;
      if (!path || path.split('/').some(part => !part || part.startsWith('.') || part === '..')) continue;
      const fileName = path.slice(path.lastIndexOf('/') + 1);
      const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
      if (!new Set(['.css','.scss','.sass','.html','.js','.jsx','.ts','.tsx','.mjs','.cjs','.json','.md','.mdx','.svg','.txt','.xml','.webmanifest','.yaml','.yml','.toml','.py','.php','.java','.cs','.go','.rs','.sh','.sql','.properties','.gradle','.kts','.mod','.sum','.csproj','.sln','.ini','.conf','.lock']).has(extension) && fileName.toLowerCase() !== 'artisan') continue;
      const bytes = await entry.async('nodebuffer');
      if (bytes.includes(0)) continue;
      files[path] = bytes.toString('utf8');
    }
    return Object.keys(files).length ? files : fallback;
  } catch (error) {
    if (error instanceof WorkspaceSourceError && error.status === 404) return fallback;
    throw error;
  }
}

function unavailableResponse() {
  return NextResponse.json({
    error: 'Cloudflare Workers previews are not configured.',
    requiredEnvironment: getCloudflarePreviewConfig().requiredEnvironment,
  }, { status: 503 });
}

function admissionErrorResponse(error: { code?: string; message?: string }) {
  const message = error.message || '';
  if (message.includes('preview_job_active')) {
    return NextResponse.json({ error: 'A preview is already queued or running for this project.' }, { status: 409 });
  }
  if (message.includes('preview_user_daily_limit')) {
    return NextResponse.json({ error: 'The per-account daily preview limit has been reached.' }, { status: 429 });
  }
  if (message.includes('preview_user_monthly_limit')) {
    return NextResponse.json({ error: 'Your monthly build allowance has been reached.' }, { status: 429 });
  }
  if (message.includes('preview_account_monthly_limit')) {
    return NextResponse.json({ error: 'The Cloudflare preview capacity limit has been reached. Try again later.' }, { status: 429 });
  }
  if (message.includes('preview_project_not_found')) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }
  console.error('Cloudflare preview admission failed:', error.code || 'unknown');
  return NextResponse.json({ error: 'A Cloudflare preview job could not be created.' }, { status: 503 });
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const context = await getProfile(req);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: 'Workspace ID is invalid.' }, { status: 400 });
  const access = await getProjectAccess(context.user.id, context.profile, id, 'read');
  if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  const workspaceId = access.id;
  const { data: livePreview } = await adminSupabase().from('cloudflare_live_previews')
    .select('id').eq('project_id', workspaceId).eq('owner_id', context.user.id).maybeSingle();
  if (livePreview) {
    const { GET: getLivePreview } = await import('../live-preview/route');
    return getLivePreview(req, { params });
  }
  const { data: preview, error } = await adminSupabase().from('cloudflare_preview_jobs')
    .select('id,status,branch_name,deployment_url,error_code,created_at,started_at,completed_at,lease_owner')
    .eq('project_id', workspaceId)
    .eq('user_id', context.user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Preview status could not be loaded. Apply the Cloudflare preview migration.' }, { status: 503 });

  let workerProgress: { stage?: string; last_seen_at?: string } | null = null;
  if (preview?.lease_owner && preview.status === 'running') {
    const { data } = await adminSupabase().from('cloudflare_preview_worker_heartbeats')
      .select('last_seen_at,metadata')
      .eq('worker_id', preview.lease_owner)
      .maybeSingle();
    const metadata = data?.metadata && typeof data.metadata === 'object' ? data.metadata as Record<string, unknown> : {};
    workerProgress = { stage: typeof metadata.stage === 'string' ? metadata.stage : 'starting_preview_server', last_seen_at: data?.last_seen_at || undefined };
  }

  // Reconcile both queue and worker liveness on every poll. Queued jobs have
  // no worker heartbeat; running jobs must have a recent heartbeat for their lease.
  let visiblePreview = preview;
  if (preview && (preview.status === 'queued' || preview.status === 'running')) {
    const now = Date.now();
    const queuedAt = Date.parse(preview.created_at || '');
    let timedOut = preview.status === 'queued'
      ? Number.isFinite(queuedAt) && now - queuedAt > 3 * 60_000
      : false;

    if (preview.status === 'running') {
      const startedAt = Date.parse(preview.started_at || preview.created_at || '');
      let lastHeartbeatAt = Number.NaN;
      if (preview.lease_owner) {
        lastHeartbeatAt = Date.parse(workerProgress?.last_seen_at || '');
      }
      const livenessAt = Number.isFinite(lastHeartbeatAt) ? lastHeartbeatAt : startedAt;
      timedOut = Number.isFinite(livenessAt) && now - livenessAt > 3 * 60_000;
    }

    if (timedOut) {
      const { data: failedJob, error: staleUpdateError } = await adminSupabase()
        .from('cloudflare_preview_jobs')
        .update({
          status: 'failed',
          error_code: 'preview_worker_timeout',
          completed_at: new Date().toISOString(),
          lease_owner: null,
          lease_expires_at: null,
        })
        .eq('id', preview.id)
        .eq('user_id', context.user.id)
        .in('status', ['queued', 'running'])
        .select('id,status,branch_name,deployment_url,error_code,created_at,started_at,completed_at,lease_owner')
        .maybeSingle();
      if (staleUpdateError) {
        console.error('Stale preview queue state could not be reconciled:', staleUpdateError.code || 'unknown');
      } else if (failedJob) {
        visiblePreview = failedJob;
      }
    }
  }
  return NextResponse.json({ preview: visiblePreview ? { ...visiblePreview, worker_progress: workerProgress } : null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest, { params }: RouteContext) {
  const context = await getProfile(req);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const config = getCloudflarePreviewConfig();
  if (!config.enabled) return unavailableResponse();

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: 'Workspace ID is invalid.' }, { status: 400 });
  const access = await getProjectAccess(context.user.id, context.profile, id, 'write');
  if (!access) return NextResponse.json({ error: 'Workspace edit access required to create a preview.' }, { status: 403 });
  const workspaceId = access.id;
  const db = adminSupabase();
  const { data: project, error: projectError } = await db.from('projects')
    .select('id,type,files')
    .eq('id', workspaceId)
    .maybeSingle();
  if (projectError) return NextResponse.json({ error: 'Workspace could not be loaded.' }, { status: 503 });
  if (!project) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });

  const owner = isPlatformOwner(context.profile);
  const plan = await getEffectiveUserPlan(context.user.id, owner);
  const projectType = typeof project.type === 'string' ? project.type : '';
  const requiredFeature = projectType === 'saas' ? 'saas-builder' : projectType === 'web_app' ? 'web-app-builder' : 'website-builder';
  if (!plan.projectTypes.includes(projectType as 'website' | 'web_app' | 'saas') || !planAllows(plan, requiredFeature)) {
    return NextResponse.json({ error: 'Previews are not included for this project type or plan.' }, { status: 403 });
  }

  let previewSource: unknown;
  try { previewSource = await resolvePreviewSource(context.user.id, workspaceId, project.files); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Workspace source could not be loaded for preview.' }, { status: error instanceof WorkspaceSourceError ? error.status : 503 }); }
  const compatiblePreviewSource = recoverHtmlPreviewEntry(previewSource) || previewSource;
  const liveRuntime = compatiblePreviewSource && typeof compatiblePreviewSource === 'object'
    ? detectLivePreviewRuntime(Object.keys(compatiblePreviewSource as Record<string, unknown>))
    : null;
  if (liveRuntime) {
    const { POST: createLivePreview } = await import('../live-preview/route');
    return createLivePreview(req, { params });
  }

  // Browser-renderable React/Next pages use a preview-only HTML entry. The
  // original workspace source is never scaffolded, rewritten, or overwritten.
  const sourceFiles = compatiblePreviewSource && typeof compatiblePreviewSource === 'object'
    ? compatiblePreviewSource as Record<string, unknown>
    : {};
  const sourcePackage = (() => {
    try { return JSON.parse(typeof sourceFiles['package.json'] === 'string' ? sourceFiles['package.json'] as string : '{}') as Record<string, unknown>; }
    catch { return {}; }
  })();
  const sourceDependencies = {
    ...(sourcePackage.dependencies && typeof sourcePackage.dependencies === 'object' ? sourcePackage.dependencies as Record<string, unknown> : {}),
    ...(sourcePackage.devDependencies && typeof sourcePackage.devDependencies === 'object' ? sourcePackage.devDependencies as Record<string, unknown> : {}),
  };
  const hasNextAppRouter = Object.keys(sourceFiles).some(path => /^(?:src\\/)?app\\/(?:page|layout)\\.(?:tsx|ts|jsx|js)$/i.test(path));
  const hasNextConfig = Object.keys(sourceFiles).some(path => /^next\\.config\\.(?:js|mjs|cjs|ts)$/i.test(path));
  const isNextJsProject = (typeof sourceDependencies.next === 'string' && Boolean(sourceDependencies.next.trim())) || hasNextAppRouter || hasNextConfig;
  // Next.js App Router projects must go through OpenNext. The generic React
  // HTML fallback deliberately emits a "Braverton Preview" document and does
  // not execute the user's root layout or server-rendered route tree.
  const instantReactFiles = isNextJsProject ? null : createInstantReactPreviewFiles(compatiblePreviewSource);
  const scaffold = instantReactFiles
    ? { files: instantReactFiles, addedFiles: {} }
    : ensureNextJsPreviewScaffold(compatiblePreviewSource);
  if (!instantReactFiles && Object.keys(scaffold.addedFiles).length) {
    try { await mergeWorkspaceFiles(context.user.id, workspaceId, scaffold.addedFiles); }
    catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Required Next.js preview files could not be saved.' }, { status: error instanceof WorkspaceSourceError ? error.status : 503 });
    }
  }
  const validation = validateCloudflareWorkerPreviewFiles(scaffold.files);
  if (!validation.ok) {
    const error = validation.code === 'missing_index'
      ? 'A root index.html or supported Next.js app entry is required for a preview.'
      : validation.code === 'unsupported_file'
        ? 'Only static web assets or supported Next.js source files can be previewed.'
        : validation.code === 'sensitive_credential'
          ? 'Workspace source contains a recognizable credential pattern. Remove sensitive values before creating a public preview.'
        : validation.code === 'file_too_large' || validation.code === 'too_many_files'
          ? 'Preview source exceeds the configured file-count or size limits.'
          : 'Workspace files are not a valid static or Next.js preview bundle.';
    return NextResponse.json({
      error,
      limits: {
        files: MAX_CLOUDFLARE_PREVIEW_FILES,
        fileBytes: MAX_CLOUDFLARE_PREVIEW_FILE_BYTES,
        totalBytes: MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES,
      },
    }, { status: 422 });
  }

  const { data, error } = await db.rpc('create_cloudflare_preview_job', {
    p_user_id: context.user.id,
    p_project_id: workspaceId,
    p_static_files: validation.files,
    p_monthly_limit: plan.limits.monthlyBuilds,
  });
  if (error) return admissionErrorResponse(error);
  const job = Array.isArray(data) ? data[0] : data;
  if (!job || typeof job !== 'object') {
    console.error('Cloudflare preview admission returned no job.');
    return NextResponse.json({ error: 'A Cloudflare preview job could not be created.' }, { status: 503 });
  }

  // Dispatch the worker immediately. The five-minute scheduled poll remains a
  // recovery path, but it is too slow to be the primary trigger for a 3-minute
  // stale-queue policy.
  try {
    const githubToken = await getGitHubAppInstallationToken({
      owner: 'mrnonchalant984-hash',
      repository: 'LEOOS',
    });
    const dispatch = await fetch(
      'https://api.github.com/repos/mrnonchalant984-hash/LEOOS/actions/workflows/cloudflare-preview-worker.yml/dispatches',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + githubToken,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          'User-Agent': 'Braverton-Preview-Dispatcher',
        },
        body: JSON.stringify({ ref: 'main' }),
        signal: AbortSignal.timeout(12_000),
        cache: 'no-store',
      },
    );
    if (dispatch.status !== 204) {
      throw new Error('GitHub Actions workflow dispatch returned HTTP ' + dispatch.status + '.');
    }
  } catch (dispatchError) {
    console.error('Cloudflare preview worker dispatch failed:', dispatchError instanceof Error ? dispatchError.message.slice(0, 240) : 'unknown error');
    await db.from('cloudflare_preview_jobs').update({
      status: 'failed',
      error_code: 'preview_worker_configuration_failed',
      completed_at: new Date().toISOString(),
      static_files: {},
    }).eq('id', job.id).eq('user_id', context.user.id).eq('status', 'queued');
    return NextResponse.json({
      error: 'The preview job was saved, but GitHub Actions could not start the preview worker. Check the Braverton GitHub App Actions permission and installation, then retry preview.',
    }, { status: 503 });
  }

  return NextResponse.json({
    preview: {
      id: job.id,
      status: job.status,
      branch_name: job.branch_name,
      created_at: job.created_at,
    },
  }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
}
