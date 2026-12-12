import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
import { defs } from '@/lib/agents/registry';
import { getCapabilityMappingSummary, listIntegrationKeys } from '@/lib/agents/integration-map';
import { searchWeb } from '@/lib/ai/web-search';
import { generateText } from '@/lib/ai/provider-registry';
import { getDefaultTextModel } from '@/lib/ai/model-catalog';
import { getMainWebsiteGitHubToken } from '@/lib/mcp/github-app-auth';
import JSZip from 'jszip';
import { queueGitHubRuntimeJob } from '@/lib/runtime/github-actions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type ProbeStatus = 'healthy' | 'degraded' | 'unavailable' | 'not_configured' | 'manual_verification_required';
type ProbeResult = { integration_key: string; status: ProbeStatus; summary: string; duration_ms: number; metadata?: Record<string, unknown> };

const CONFIG_ONLY: Record<string, { configured: () => boolean; summary: string }> = {
  web3forms: { configured: () => Boolean(process.env.WEB3FORMS_ACCESS_KEY || process.env.WEB3FORMS_KEY), summary: 'Credential is present; delivery is not tested because a probe would send an email.' },
  paystack: { configured: () => Boolean(process.env.PAYSTACK_SECRET_KEY), summary: 'Credential is present; no payment or refund operation was attempted.' },
};

async function runProbe(key: string, userId: string): Promise<ProbeResult> {
  const started = Date.now();
  const done = (status: ProbeStatus, summary: string, metadata: Record<string, unknown> = {}): ProbeResult =>
    ({ integration_key: key, status, summary, duration_ms: Date.now() - started, metadata });

  try {
    if (key === 'supabase') {
      const { error } = await adminSupabase().from('profiles').select('id', { head: true, count: 'exact' }).limit(1);
      return error ? done('unavailable', 'Supabase authenticated server query failed.') : done('healthy', 'Supabase server connection and read-only query succeeded.');
    }
    if (key === 'support_storage') {
      const { data, error } = await adminSupabase().storage.getBucket('support-attachments');
      if (error || !data) return done('unavailable', 'Private support attachment bucket is not available.');
      const privateBucket = data.public === false;
      const sizeLimit = Number(data.file_size_limit || 0);
      return done(privateBucket && sizeLimit === 8 * 1024 * 1024 ? 'healthy' : 'degraded',
        privateBucket ? 'Private support bucket metadata is reachable and matches the expected privacy/size configuration; actual file transfer still needs an end-to-end test.' : 'Support bucket is reachable but is not private.',
        { is_private: privateBucket, file_size_limit: sizeLimit });
    }
    if (key === 'tavily') {
      if (!process.env.TAVILY_API_KEY?.trim()) return done('not_configured', 'TAVILY_API_KEY is not configured on the server.');
      const results = await searchWeb('Braverton software platform official information');
      return done(results.length ? 'healthy' : 'degraded',
        results.length ? 'Live Tavily Search succeeded.' : 'Tavily responded but returned no usable sources.',
        { result_count: results.length });
    }
    if (key === 'gemini') {
      if (!process.env.GEMINI_API_KEY?.trim() && !process.env.GOOGLE_API_KEY?.trim()) return done('not_configured', 'Gemini server credential is not configured.');
      const model = getDefaultTextModel('chat');
      const result = await generateText({ model, messages: [{ role: 'user', content: 'Reply with the single word OK.' }], maxOutputTokens: 64, temperature: 0 });
      return done(result.text.trim() ? 'healthy' : 'degraded', result.text.trim() ? 'Gemini minimal text-generation probe succeeded; image, audio and computer-use paths still need separate end-to-end tests.' : 'Gemini responded without usable text.', { model: result.model, provider: result.provider });
    }
    if (key === 'github_app' || key === 'github_actions_runtime') {
      const owner = (process.env.LEO_WORKSPACE_GITHUB_OWNER || 'mrnonchalant984-hash').trim();
      const repository = (process.env.LEO_WORKSPACE_GITHUB_REPOSITORY || 'LEOOSRUNTIME').trim();
      const mainRepository = (process.env.LEO_MAIN_WEBSITE_REPOSITORY || `${owner}/LEOOS`).split('/').pop() || 'LEOOS';
      const workflow = (process.env.LEO_WORKSPACE_GITHUB_WORKFLOW || 'workspace-runtime.yml').trim();
      const targetRepository = key === 'github_app' ? mainRepository : repository;
      const token = await getMainWebsiteGitHubToken({ owner, repository: targetRepository, fallbackToken: process.env.GITHUB_TOKEN });
      const endpoint = key === 'github_app'
        ? `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(mainRepository)}`
        : `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/actions/workflows/${encodeURIComponent(workflow)}`;
      const response = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Braverton-Integration-Probe' },
        cache: 'no-store', signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return done('unavailable', `GitHub read-only connectivity probe failed (HTTP ${response.status}).`, { http_status: response.status });
      const payload = await response.json().catch(() => ({})) as { private?: boolean; state?: string; name?: string };
      if (key === 'github_app') {
        const actualVisibility = typeof payload.private === 'boolean' ? (payload.private ? 'private' : 'public') : null;
        const configuredVisibility = (process.env.LEO_MAIN_WEBSITE_REPOSITORY_VISIBILITY || '').trim().toLowerCase();
        const expectedVisibility = configuredVisibility === 'private' || configuredVisibility === 'public' ? configuredVisibility : null;
        const visibilityMatches = actualVisibility !== null && (!expectedVisibility || expectedVisibility === actualVisibility);
        return done(visibilityMatches ? 'healthy' : 'degraded',
          visibilityMatches
            ? `GitHub repository is reachable and its ${actualVisibility} visibility matches the configured repository visibility; write permission was not tested.`
            : 'GitHub repository is reachable, but its visibility could not be verified against the configured private/public setting.',
          { repository_visibility: actualVisibility, expected_visibility: expectedVisibility });
      }
      if (payload.state !== 'active') return done('degraded','Runtime workflow is reachable but is not active.',{workflow_name:payload.name||workflow,workflow_state:payload.state||'unknown',repository});
      if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 32) return done('not_configured','CRON_SECRET must be configured to queue and verify the private runtime healthcheck.');
      const zip = new JSZip();
      zip.file('runtime-metadata.json',JSON.stringify({healthcheck:true,source:'braverton_owner_integration_probe'}));
      const archive = Buffer.from(await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:3}}));
      const job = await queueGitHubRuntimeJob({userId,kind:'browser',operation:'healthcheck',archive,metadata:{source:'admin_integration_probe'}});
      return done('degraded','Workflow is reachable. A real ephemeral Chromium runner healthcheck was queued; it is not marked healthy until the runner returns a successful result.',{workflow_name:payload.name||workflow,workflow_state:payload.state,repository,runtime_job_id:job.job_id,runtime_job_status:'queued'});
    }
    if (key === 'vercel') {
      const token = process.env.VERCEL_TOKEN?.trim();
      const projectId = (process.env.LEO_MAIN_WEBSITE_VERCEL_PROJECT_ID || process.env.VERCEL_PROJECT_ID || '').trim();
      if (!token || !projectId) return done('not_configured', 'VERCEL_TOKEN and VERCEL_PROJECT_ID are required for a read-only project probe.');
      const endpoint = new URL(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}`);
      if (process.env.VERCEL_TEAM_ID?.trim()) endpoint.searchParams.set('teamId',process.env.VERCEL_TEAM_ID.trim());
      const response = await fetch(endpoint.toString(), {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(10_000),
      });
      return done(response.ok ? 'healthy' : 'unavailable', response.ok ? 'Vercel project metadata is reachable; no deployment was started.' : `Vercel project read probe failed (HTTP ${response.status}).`, { http_status: response.status });
    }
    const manualChecks: Record<string,string> = {
      google_veo: 'Video generation provider is mapped, but no generation request was sent or credits consumed.',
      external_email: 'Email is a per-user authorized connector; no mailbox read or message send was attempted.',
      external_calendar: 'Calendar is a per-user authorized connector; no calendar records were read or changed.',
      external_crm: 'CRM is a customer-authorized connector; no customer records were accessed.',
      external_analytics: 'Analytics is a customer-authorized connector; no account data was queried.',
    };
    if (manualChecks[key]) return done('manual_verification_required',manualChecks[key]);
    const config = CONFIG_ONLY[key];
    if (config) return done(config.configured() ? 'manual_verification_required' : 'not_configured', config.summary);
    return done('manual_verification_required', 'No safe automated probe is implemented for this provider.');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Provider probe failed.';
    return done('unavailable', message.slice(0, 500));
  }
}

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const db = adminSupabase();
  const { data: probes, error } = await db.from('braverton_integration_probe_runs')
    .select('id,integration_key,status,summary,duration_ms,metadata,created_at')
    .order('created_at', { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: 'Integration probe history is unavailable.' }, { status: 503 });
  for (const probe of probes || []) {
    const runtimeJobId = (probe.metadata as Record<string,unknown>|null)?.runtime_job_id;
    if (probe.integration_key !== 'github_actions_runtime' || probe.status !== 'degraded' || typeof runtimeJobId !== 'string') continue;
    const { data: job } = await db.from('private_runtime_jobs').select('status,result,error').eq('id',runtimeJobId).eq('owner_id',owner.user.id).maybeSingle();
    if (!job || !['completed','failed'].includes(job.status)) continue;
    const output = typeof job.result?.stdout === 'string' ? job.result.stdout : '';
    const success = job.status === 'completed' && job.result?.exit_code === 0 && output.includes('"browser_content_verified":true');
    let runner: Record<string,unknown> = {};
    try { runner = JSON.parse(output) as Record<string,unknown>; } catch { /* Keep only safe status fields. */ }
    await db.from('braverton_integration_probe_runs').update({
      status: success ? 'healthy' : 'unavailable',
      summary: success ? 'The ephemeral GitHub Actions runner launched Chromium and completed a local page verification.' : 'The ephemeral runtime healthcheck completed unsuccessfully.',
      metadata: { ...(probe.metadata as Record<string,unknown>||{}), runtime_job_status:job.status, runner },
    }).eq('id',probe.id);
    probe.status = success ? 'healthy' : 'unavailable';
    probe.summary = success ? 'The ephemeral GitHub Actions runner launched Chromium and completed a local page verification.' : 'The ephemeral runtime healthcheck completed unsuccessfully.';
    probe.metadata = { ...(probe.metadata as Record<string,unknown>||{}), runtime_job_status:job.status, runner };
  }
  const latest = new Map<string, unknown>();
  for (const probe of probes || []) if (!latest.has(probe.integration_key)) latest.set(probe.integration_key, probe);
  const mapping = getCapabilityMappingSummary(defs);
  return NextResponse.json({
    totalRegistered: defs.length,
    mappedCapabilities: mapping.mappedBindings,
    unmappedCapabilities: mapping.unmappedBindings,
    integrations: listIntegrationKeys().map(key => ({ key, latest: latest.get(key) || null })),
    engineers: defs.map(agent => ({
      id: agent.id, name: agent.name, category: agent.category,
      capabilities: mapping.rows.filter(row => row.agentId === agent.id).map(({ agentId, ...binding }) => binding),
    })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { integrations?: unknown } | null;
  const allowed = listIntegrationKeys();
  const requested = Array.isArray(body?.integrations)
    ? [...new Set(body.integrations.filter((value): value is string => typeof value === 'string' && allowed.includes(value as never)))]
    : allowed;
  if (!requested.length) return NextResponse.json({ error: 'Select at least one supported integration probe.' }, { status: 400 });

  const results = await Promise.all(requested.map(key => runProbe(key,owner.user.id)));
  await Promise.all(results.map(async result => {
    const { error } = await adminSupabase().from('braverton_integration_probe_runs').insert({
      integration_key: result.integration_key,
      status: result.status,
      summary: result.summary,
      duration_ms: result.duration_ms,
      metadata: result.metadata || {},
      probed_by: owner.user.id,
    });
    if (error) console.warn('Integration probe result could not be persisted', { integration: result.integration_key });
  }));
  return NextResponse.json({ results, note: 'Read-only probes do not send email, move money, publish deployments, or execute customer code.' }, { headers: { 'Cache-Control': 'no-store' } });
}
