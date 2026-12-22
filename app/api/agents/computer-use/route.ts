import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getProfile, adminSupabase } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { queueGitHubRuntimeJob } from '@/lib/runtime/github-actions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const MAX_TASK = 4000;
const ASSERTION_TYPES = new Set(['url_contains', 'title_contains', 'text_visible', 'text_not_visible', 'selector_visible', 'selector_count_min']);
function validateBrowserAssertions(value: unknown) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) throw new Error('Provide at most 20 browser assertions.');
  return value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid browser assertion.');
    const assertion = item as Record<string, unknown>;
    if (typeof assertion.type !== 'string' || !ASSERTION_TYPES.has(assertion.type)) throw new Error(`Assertion ${index + 1} has an unsupported type.`);
    if (typeof assertion.value !== 'string' || !assertion.value.trim() || assertion.value.length > 500) throw new Error(`Assertion ${index + 1} requires a value up to 500 characters.`);
    if (assertion.type === 'selector_count_min' && (!Number.isInteger(assertion.min) || Number(assertion.min) < 0 || Number(assertion.min) > 100)) throw new Error(`Assertion ${index + 1} requires min between 0 and 100.`);
    return { type: assertion.type, value: assertion.value.trim(), ...(assertion.type === 'selector_count_min' ? { min: assertion.min } : {}) };
  });
}

function allowedHosts(value: unknown, startHost: string): string[] {
  if (!Array.isArray(value) || value.length > 19) return [startHost];
  const hosts = [...new Set(value.map(v => String(v).trim().toLowerCase()).filter(Boolean))];
  if (hosts.some(host => host.length > 253 || !/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(host))) {
    throw new Error('Allowed browser hosts must be exact public DNS hostnames.');
  }
  return [...new Set([startHost, ...hosts])];
}

export async function POST(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  // Browser access is available to every authenticated account; per-user limits and the isolated read-only runner remain enforced.
  const limited = await enforceUserRateLimit(ctx.user.id, 'bram-computer-use', 5, 3600);
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const task = typeof body?.task === 'string' ? body.task.trim() : '';
  const projectId = typeof body?.projectId === 'string' ? body.projectId.trim() : typeof body?.project_id === 'string' ? body.project_id.trim() : '';
  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!task || task.length > MAX_TASK) return NextResponse.json({ error: 'A task of 1–4,000 characters is required.' }, { status: 400 });
  let assertions: Array<Record<string, unknown>>;
  try { assertions = validateBrowserAssertions(body?.assertions); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid browser assertions.' }, { status: 400 }); }
  const requestedViewport = body?.viewport && typeof body.viewport === 'object' ? body.viewport : {};
  const viewport = {
    width: Math.min(1920, Math.max(320, Number.isInteger(requestedViewport.width) ? requestedViewport.width : 1280)),
    height: Math.min(1200, Math.max(240, Number.isInteger(requestedViewport.height) ? requestedViewport.height : 800)),
  };
  if (projectId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
    return NextResponse.json({ error: 'A valid project ID is required.' }, { status: 400 });
  }

  let url: URL;
  let workspaceId: string | null = null;
  if (projectId) {
    const access = await getProjectAccess(ctx.user.id, ctx.profile, projectId, 'read');
    if (!access) return NextResponse.json({ error: 'Project not found or read access denied.' }, { status: 404 });
    workspaceId = access.id;
    const { data: preview, error: previewError } = await adminSupabase().from('cloudflare_preview_jobs')
      .select('deployment_url')
      .eq('project_id', workspaceId).eq('status', 'deployed')
      .not('deployment_url', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (previewError) return NextResponse.json({ error: 'The saved project preview could not be verified.' }, { status: 503 });
    if (!preview?.deployment_url) return NextResponse.json({ error: 'Create a successful project preview before running browser tests.' }, { status: 409 });
    try { url = new URL(preview.deployment_url); } catch { return NextResponse.json({ error: 'The saved project preview URL is invalid.' }, { status: 503 }); }
  } else {
    try { url = new URL(rawUrl); } catch { return NextResponse.json({ error: 'A valid starting URL is required.' }, { status: 400 }); }
  }
  if ((projectId && url.protocol !== 'https:') || !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.hostname === 'localhost' || url.hostname.endsWith('.local') || url.hostname.endsWith('.internal') ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname) || url.hostname.includes(':')) {
    return NextResponse.json({ error: 'The starting URL must use a public DNS hostname.' }, { status: 400 });
  }

  let domains: string[];
  try { domains = projectId ? [url.hostname.toLowerCase()] : allowedHosts(body?.allowedDomains, url.hostname.toLowerCase()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid allowed host list.' }, { status: 400 }); }

  try {
    const zip = new JSZip();
    zip.file('runtime-metadata.json', JSON.stringify({ task, url: url.href, allowedDomains: domains, projectId: workspaceId, assertions, viewport }));
    const archive = Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 5 } }));
    const job = await queueGitHubRuntimeJob({
      userId: ctx.user.id,
      projectId: workspaceId,
      kind: 'browser',
      operation: 'computer_use',
      archive,
      metadata: { source: 'bram_computer_use', url_host: url.hostname, project_id: workspaceId, task_summary: task.slice(0, 160) },
    });
    try {
      await adminSupabase().from('agent_execution_events').insert({
        user_id: ctx.user.id,
        agent_id: 'bram',
        event_type: 'computer_use_queued',
        status: 'queued',
        metadata: { runtime_job_id: job.job_id, url_host: url.hostname, provider: 'github_actions' },
      });
    } catch {
      // Queueing the runtime job is authoritative; diagnostics must not fail the request.
    }
    return NextResponse.json({
      ...job,
      status: 'queued',
      poll_url: '/api/runtime/jobs/' + job.job_id,
      message: 'Bram browser task was queued on a temporary isolated runner. Explicit assertions and viewport evidence are included when requested; poll the job URL for the result.',
    }, { status: 202, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Browser task could not be queued.' }, { status: 503 });
  }
}

export async function PUT(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const jobId = typeof body?.jobId === 'string' ? body.jobId.trim() : '';
  const approvalId = typeof body?.approvalId === 'string' ? body.approvalId.trim() : '';
  const decision = body?.decision === 'approve' || body?.decision === 'deny' ? body.decision : '';
  if (body?.confirm !== true || !decision ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(approvalId)) {
    return NextResponse.json({ error: 'A valid browser job, approval request, decision, and explicit confirmation are required.' }, { status: 400 });
  }
  const db = adminSupabase();
  const { data, error } = await db.from('private_runtime_jobs')
    .select('id,kind,status,metadata')
    .eq('id', jobId).eq('owner_id', ctx.user.id).eq('kind', 'browser').maybeSingle();
  if (error || !data || data.status !== 'running') return NextResponse.json({ error: 'The browser job is not active or does not belong to this account.' }, { status: 404 });
  const metadata = data.metadata && typeof data.metadata === 'object' && !Array.isArray(data.metadata)
    ? data.metadata as Record<string, unknown> : {};
  const pending = metadata.approval_request && typeof metadata.approval_request === 'object' && !Array.isArray(metadata.approval_request)
    ? metadata.approval_request as Record<string, unknown> : null;
  if (!pending || pending.id !== approvalId || !['navigation', 'action'].includes(String(pending.type)) || pending.status !== 'pending') {
    return NextResponse.json({ error: 'This browser approval is no longer pending.' }, { status: 409 });
  }
  const expiresAt = typeof pending.expires_at === 'string' ? Date.parse(pending.expires_at) : Number.NaN;
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return NextResponse.json({ error: 'This browser approval has expired. Start a new browser task if needed.' }, { status: 410 });
  }
  const hostname = typeof pending.hostname === 'string' ? pending.hostname : '';
  if (pending.type === 'navigation' && (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(hostname) ||
      hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal'))) {
    return NextResponse.json({ error: 'The requested host is not an eligible public hostname.' }, { status: 403 });
  }
  if (pending.type === 'action' && (typeof pending.intent !== 'string' || !pending.intent.trim() ||
      /password|one-time-code|credit card|bank account|payment details/i.test(pending.intent))) {
    return NextResponse.json({ error: 'This browser action cannot be approved through automation.' }, { status: 403 });
  }
  const updatedMetadata = {
    ...metadata,
    approval_request: { ...pending, status: decision === 'approve' ? 'approved' : 'denied', decided_at: new Date().toISOString(), decided_by: ctx.user.id },
  };
  const update = await db.from('private_runtime_jobs')
    .update({ metadata: updatedMetadata })
    .eq('id', jobId).eq('owner_id', ctx.user.id).eq('status', 'running').eq('metadata', metadata)
    .select('id').maybeSingle();
  if (update.error || !update.data) return NextResponse.json({ error: 'The browser approval changed concurrently. Refresh the job and try again.' }, { status: 409 });
  return NextResponse.json({ ok: true, job_id: jobId, approval_id: approvalId, decision, hostname: hostname || null, intent: pending.type === 'action' ? pending.intent : null }, { headers: { 'Cache-Control': 'private, no-store' } });
}
