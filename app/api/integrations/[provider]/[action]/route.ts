import { NextRequest, NextResponse } from 'next/server';
import { isIP } from 'node:net';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { getBoundGitHubAppInstallationId, openConnectionConfig, sealConnectionConfig, type CustomerProvider } from '@/lib/integrations/customer-connections';
import { getGitHubAppInstallationTokenForId } from '@/lib/mcp/github-app-auth';
import { containsGithubSecret, isSafeGithubPath, isSafeGithubRef, isSensitiveGithubPath } from '@/lib/integrations/github-repository-security';
import { verifyPlatformApprovalToken } from '@/lib/integrations/platform-approval';

export const runtime = 'nodejs';
type Json = Record<string, unknown>;
const GRAPH = process.env.META_GRAPH_VERSION || 'v23.0';
const validDomain = (value: string) => value.length <= 253 && isIP(value) === 0 && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(value);
class ProviderOperationError extends Error {
  constructor(message: string, readonly status = 502, readonly retryAfter: string | null = null) { super(message); }
}
async function providerFetch(url: string, token: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(url, { ...init, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
  const data = await response.json().catch(() => ({})) as Json;
  if (!response.ok) {
    const detail = typeof data.error === 'object' && data.error && 'message' in data.error ? String((data.error as Json).message) : `Provider returned HTTP ${response.status}.`;
    throw new ProviderOperationError(detail.slice(0, 400), response.status, response.headers.get('retry-after'));
  }
  return data;
}
async function assertGithubRepoWritable(repo: string, token: string) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('Provide a valid owner/repository.');
  const metadata = await providerFetch(`https://api.github.com/repos/${repo}`, token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton', 'X-GitHub-Api-Version': '2022-11-28' } });
  const permissions = metadata.permissions && typeof metadata.permissions === 'object' ? metadata.permissions as Json : {};
  if (metadata.archived === true) throw new Error('This repository is archived and cannot be modified.');
  if (permissions.push !== true) throw new Error('The connected GitHub account does not have push permission for this repository.');
  return metadata;
}
async function getConnection(userId: string, provider: CustomerProvider, connectionId?: string) {
  let query = adminSupabase().from('user_integrations').select('id,credential_ciphertext,status,metadata').eq('user_id', userId).eq('provider', provider).in('status', ['verified', 'configured']).order('created_at', { ascending: false }).limit(1);
  if (connectionId) query = adminSupabase().from('user_integrations').select('id,credential_ciphertext,status,metadata').eq('user_id', userId).eq('provider', provider).eq('id', connectionId).in('status', ['verified', 'configured']).limit(1);
  const { data, error } = await query.maybeSingle();
  if (error || !data) throw new Error(`Connect ${provider} in your own Integrations settings first.`);
  let config = openConnectionConfig(data.credential_ciphertext);
  if (provider === 'github' && config.auth_method === 'github_app') {
    const installationId = getBoundGitHubAppInstallationId(config, data.metadata);
    const metadata = data.metadata && typeof data.metadata === 'object' ? data.metadata as Record<string, unknown> : {};
    const accountLogin = typeof config.account_login === 'string' ? config.account_login : typeof metadata.account_login === 'string' ? metadata.account_login : '';
    const accountType = config.account_type === 'Organization' || metadata.account_type === 'Organization' ? 'Organization' : 'User';
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(accountLogin)) throw new Error('The saved GitHub App account identity is incomplete. Reconnect GitHub.');
    // Require callback-created, server-written ownership proof and verify the live installation owner before token minting.
    config = { ...config, token: await getGitHubAppInstallationTokenForId(installationId, { login: accountLogin, type: accountType }) };
  }
  if ((provider === 'firebase' || provider === 'youtube' || provider === 'gmail') && config.refresh_token && Number(config.expires_at || 0) < Date.now() + 60_000) {
    const refreshed = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_OAUTH_CLIENT_ID || '', client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || '', refresh_token: config.refresh_token, grant_type: 'refresh_token' }).toString(), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
    const tokenData = await refreshed.json().catch(() => ({})) as Json;
    if (!refreshed.ok || typeof tokenData.access_token !== 'string') throw new Error('Google authorization expired. Reconnect this account to restore access.');
    config = { ...config, access_token: tokenData.access_token, expires_at: String(Date.now() + Number(tokenData.expires_in || 3600) * 1000) };
    await adminSupabase().from('user_integrations').update({ credential_ciphertext: sealConnectionConfig(config), last_verified_at: new Date().toISOString(), status: 'verified', last_error_code: null }).eq('id', data.id).eq('user_id', userId);
  }
  return { ...data, config };
}
export async function POST(request: NextRequest, context: { params: Promise<{ provider: string; action: string }> }) {
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const limited = await enforceUserRateLimit(ctx.user.id, 'customer-integration-operation', 20, 60);
  if (limited) return limited;
  const { provider: providerParam, action } = await context.params;
  const body = await request.json().catch(() => ({})) as Json;
  const providers = ['github','vercel','supabase','firebase','openai','anthropic','google_gemini','whatsapp_business','meta','youtube','gmail','custom_mcp'];
  if (!providers.includes(providerParam)) return NextResponse.json({ error: 'Unsupported integration provider.' }, { status: 400 });
  const provider = providerParam as CustomerProvider;
  try {
    const connection = await getConnection(ctx.user.id, provider, typeof body.connectionId === 'string' ? body.connectionId : undefined);
        const c = connection.config;
    const platformWriteActions = new Set([
      'vercel:update-project-settings', 'vercel:promote-deployment', 'vercel:rollback-deployment',
      'vercel:create-project', 'vercel:deploy-git-repo', 'vercel:delete-deployment',
      'vercel:add-project-domain', 'vercel:verify-project-domain', 'vercel:create-dns-record', 'supabase:apply-migration',
    ]);
    if (platformWriteActions.has(`${provider}:${action}`)) {
      const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      const approved = verifyPlatformApprovalToken({
        token: body.approvalToken,
        userId: ctx.user.id,
        sessionId: body.sessionId,
        provider,
        action,
        body,
        secret,
      });
      if (!approved || body.confirm !== true) {
        return NextResponse.json({ error: 'This platform change requires a valid, unexpired approval for this exact operation, target, and parameter set. No provider request was made.' }, { status: 403 });
      }
    }
    let result: Json;
    if (provider === 'firebase' && action === 'project') {
      const projectId = typeof body.projectId === 'string' ? body.projectId : c.project_id;
      if (!projectId || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) throw new Error('Provide a valid Firebase project ID.');
      result = await providerFetch(`https://firebase.googleapis.com/v1beta1/projects/${encodeURIComponent(projectId)}`, c.access_token);
    } else if (provider === 'firebase' && action === 'firestore-document') {
      const projectId = typeof body.projectId === 'string' ? body.projectId : c.project_id;
      const path = typeof body.path === 'string' ? body.path.replace(/^\/+|\/+$/g, '') : '';
      if (!projectId || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) || !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+){1,19}$/.test(path) || path.split('/').length % 2 !== 0) throw new Error('Provide a valid Firebase project ID and document path (collection/document pairs).');
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path.split('/').map(encodeURIComponent).join('/')}`;
      if (body.mode === 'read') result = await providerFetch(url, c.access_token);
      else {
        if (body.confirm !== true || !body.fields || typeof body.fields !== 'object' || Array.isArray(body.fields)) throw new Error('Firestore writes require confirm=true and a valid fields object.');
        result = await providerFetch(url, c.access_token, { method: 'PATCH', body: JSON.stringify({ fields: body.fields }) });
      }
    } else if (provider === 'youtube' && action === 'channel') {
      result = await providerFetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', c.access_token);
    } else if (provider === 'youtube' && action === 'analytics') {
      const startDate = typeof body.startDate === 'string' ? body.startDate : '';
      const endDate = typeof body.endDate === 'string' ? body.endDate : '';
      const metric = typeof body.metric === 'string' && ['views','estimatedMinutesWatched','subscribersGained','likes','comments','shares'].includes(body.metric) ? body.metric : 'views';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) throw new Error('Provide valid startDate and endDate in YYYY-MM-DD format.');
      const url = new URL('https://youtubeanalytics.googleapis.com/v2/reports');
      url.searchParams.set('ids', 'channel==MINE'); url.searchParams.set('startDate', startDate); url.searchParams.set('endDate', endDate); url.searchParams.set('metrics', metric); url.searchParams.set('dimensions', 'day'); url.searchParams.set('sort', 'day');
      result = await providerFetch(url.toString(), c.access_token);
    } else if (provider === 'gmail' && action === 'list-messages') {
      const query = typeof body.query === 'string' ? body.query.trim().slice(0, 500) : 'in:anywhere';
      const maxResults = Number.isInteger(body.maxResults) ? Math.max(1, Math.min(25, Number(body.maxResults))) : 10;
      const url = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
      url.searchParams.set('q', query); url.searchParams.set('maxResults', String(maxResults));
      result = await providerFetch(url.toString(), c.access_token);
    } else if (provider === 'gmail' && action === 'get-message') {
      const messageId = typeof body.messageId === 'string' ? body.messageId : '';
      if (!/^[A-Za-z0-9_-]{8,200}$/.test(messageId)) throw new Error('Provide a valid Gmail message ID.');
      const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}`);
      url.searchParams.set('format', 'full');
      result = await providerFetch(url.toString(), c.access_token);
    } else if (provider === 'gmail' && action === 'send-message') {
      const to = typeof body.to === 'string' ? body.to.trim() : '';
      const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!/^[^\s@]+@[^\s@]+\\.[^\s@]+$/.test(to) || !subject || subject.length > 250 || !message || message.length > 12000) throw new Error('Provide a valid recipient, subject, and message (maximum 12,000 characters).');
      if (body.confirm !== true) throw new Error('Sending email requires confirm=true after reviewing the exact recipient, subject, and message.');
      const raw = Buffer.from(`To: ${to}\r\nSubject: ${subject.replace(/[\r\n]/g, ' ')}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${message}`, 'utf8').toString('base64url');
      result = await providerFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', c.access_token, { method: 'POST', body: JSON.stringify({ raw }) });
    } else if (provider === 'meta' && action === 'pages') {
      const pages = await providerFetch(`https://graph.facebook.com/${GRAPH}/me/accounts?fields=id,name,access_token,category,tasks`, c.access_token);
      result = { ...pages, data: Array.isArray(pages.data) ? (pages.data as Json[]).map(({ access_token: _secret, ...page }) => page) : [] };
    } else if (provider === 'meta' && action === 'page-insights') {
      const pageId = typeof body.pageId === 'string' ? body.pageId : '';
      const metrics = typeof body.metrics === 'string' ? body.metrics : 'page_impressions,page_engaged_users';
      if (!/^\d{3,30}$/.test(pageId)) throw new Error('Provide a valid Facebook Page ID.');
      const allowedMetrics = new Set(['page_impressions','page_engaged_users','page_post_engagements','page_fans','page_views_total']);
      const chosen = metrics.split(',').map(x => x.trim()); if (!chosen.length || chosen.some(x => !allowedMetrics.has(x))) throw new Error('One or more requested Page metrics are not supported by this endpoint.');
      const pageList = await providerFetch(`https://graph.facebook.com/${GRAPH}/me/accounts?fields=id,access_token`, c.access_token);
      const pageRows = Array.isArray(pageList.data) ? pageList.data as Json[] : []; const page = pageRows.find(row => row.id === pageId);
      if (!page || typeof page.access_token !== 'string') throw new Error('That Page is not accessible to the connected account or the required Page permissions are missing.');
      const url = new URL(`https://graph.facebook.com/${GRAPH}/${pageId}/insights`); url.searchParams.set('metric', chosen.join(','));
      result = await providerFetch(url.toString(), page.access_token);
    } else if (provider === 'meta' && action === 'send-message') {
      const pageId = typeof body.pageId === 'string' ? body.pageId : ''; const recipientId = typeof body.recipientId === 'string' ? body.recipientId : ''; const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!/^\d{3,30}$/.test(pageId) || !/^\d{3,30}$/.test(recipientId) || !message || message.length > 2000) throw new Error('Provide valid Page and recipient IDs and a message under 2,000 characters.');
      if (body.confirm !== true) throw new Error('Set confirm=true after reviewing the Messenger recipient and message.');
      const pageList = await providerFetch(`https://graph.facebook.com/${GRAPH}/me/accounts?fields=id,access_token`, c.access_token); const pages = Array.isArray(pageList.data) ? pageList.data as Json[] : []; const page = pages.find(row => row.id === pageId);
      if (!page || typeof page.access_token !== 'string') throw new Error('The selected Facebook Page is not available to this account.');
      result = await providerFetch(`https://graph.facebook.com/${GRAPH}/${pageId}/messages`, page.access_token, { method: 'POST', body: JSON.stringify({ recipient: { id: recipientId }, messaging_type: 'RESPONSE', message: { text: message } }) });
    } else if (provider === 'whatsapp_business' && action === 'send') {
      const phoneId = typeof body.phoneNumberId === 'string' ? body.phoneNumberId : c.phone_number_id;
      const to = typeof body.to === 'string' ? body.to.replace(/\D/g, '') : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!phoneId || !/^\d{5,30}$/.test(phoneId) || !/^\d{8,15}$/.test(to) || !message || message.length > 4000) throw new Error('Provide a valid WhatsApp phone number ID, recipient number, and message (max 4,000 characters).');
      if (body.confirm !== true) throw new Error('Set confirm=true after reviewing the recipient and message.');
      result = await providerFetch(`https://graph.facebook.com/${GRAPH}/${phoneId}/messages`, c.access_token, { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body: message } }) });
    } else if (provider === 'vercel' && action === 'project-domains') {
      const projectIdOrName = typeof body.projectIdOrName === 'string' ? body.projectIdOrName.trim() : '';
      if (!/^[A-Za-z0-9_.-]{1,200}$/.test(projectIdOrName)) throw new Error('Provide a valid Vercel project ID or name.');
      const domains = await providerFetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectIdOrName)}/domains?limit=100`, c.token);
      result = { project_id_or_name: projectIdOrName, domains: Array.isArray(domains.domains) ? domains.domains : [], pagination: domains.pagination ?? null };
    } else if (provider === 'vercel' && action === 'domain-readiness') {
      const projectIdOrName = typeof body.projectIdOrName === 'string' ? body.projectIdOrName.trim() : '';
      const domain = typeof body.domain === 'string' ? body.domain.trim().toLowerCase() : '';
      if (!/^[A-Za-z0-9_.-]{1,200}$/.test(projectIdOrName) || !validDomain(domain)) throw new Error('Provide a valid Vercel project and fully qualified domain name.');
      const [projectDomain, config] = await Promise.all([
        providerFetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectIdOrName)}/domains/${encodeURIComponent(domain)}`, c.token),
        providerFetch(`https://api.vercel.com/v6/domains/${encodeURIComponent(domain)}/config?projectIdOrName=${encodeURIComponent(projectIdOrName)}`, c.token),
      ]);
      result = {
        project_id_or_name: projectIdOrName,
        domain,
        verified: projectDomain.verified === true,
        verification: Array.isArray(projectDomain.verification) ? projectDomain.verification : [],
        dns: {
          configured_by: config.configuredBy ?? null,
          misconfigured: config.misconfigured === true,
          recommended_cname: Array.isArray(config.recommendedCNAME) ? config.recommendedCNAME : [],
          recommended_ipv4: Array.isArray(config.recommendedIPv4) ? config.recommendedIPv4 : [],
          accepted_certificate_challenges: Array.isArray(config.acceptedChallenges) ? config.acceptedChallenges : [],
        },
        ssl: {
          provider_managed: true,
          ready_for_automatic_issuance: config.misconfigured === false && projectDomain.verified === true,
          status: config.misconfigured === false && projectDomain.verified === true ? 'ready_for_automatic_issuance' : 'waiting_for_dns_or_verification',
        },
      };
    } else if (provider === 'vercel' && action === 'dns-records') {
      const domain = typeof body.domain === 'string' ? body.domain.trim().toLowerCase() : '';
      if (!validDomain(domain)) throw new Error('Provide a valid fully qualified domain name.');
      const records = await providerFetch(`https://api.vercel.com/v5/domains/${encodeURIComponent(domain)}/records?limit=100`, c.token);
      result = { domain, records: Array.isArray(records.records) ? records.records : Array.isArray(records) ? records : [], pagination: records.pagination ?? null };
    } else if (provider === 'vercel' && action === 'add-project-domain') {
      const projectIdOrName = typeof body.projectIdOrName === 'string' ? body.projectIdOrName.trim() : '';
      const domain = typeof body.domain === 'string' ? body.domain.trim().toLowerCase() : '';
      if (!/^[A-Za-z0-9_.-]{1,200}$/.test(projectIdOrName) || !validDomain(domain)) throw new Error('Provide a valid Vercel project and fully qualified domain name.');
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before attaching an existing domain to a project.');
      result = await providerFetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectIdOrName)}/domains`, c.token, { method: 'POST', body: JSON.stringify({ name: domain }) });
    } else if (provider === 'vercel' && action === 'verify-project-domain') {
      const projectIdOrName = typeof body.projectIdOrName === 'string' ? body.projectIdOrName.trim() : '';
      const domain = typeof body.domain === 'string' ? body.domain.trim().toLowerCase() : '';
      if (!/^[A-Za-z0-9_.-]{1,200}$/.test(projectIdOrName) || !validDomain(domain)) throw new Error('Provide a valid Vercel project and fully qualified domain name.');
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before verifying the project domain.');
      result = await providerFetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectIdOrName)}/domains/${encodeURIComponent(domain)}/verify`, c.token, { method: 'POST', body: JSON.stringify({}) });
    } else if (provider === 'vercel' && action === 'create-dns-record') {
      const domain = typeof body.domain === 'string' ? body.domain.trim().toLowerCase() : '';
      const type = typeof body.type === 'string' ? body.type.trim().toUpperCase() : '';
      const rawName = typeof body.name === 'string' ? body.name.trim() : '';
      const name = rawName === '@' ? '' : rawName;
      const value = typeof body.value === 'string' ? body.value.trim() : '';
      const ttl = body.ttl === undefined ? 60 : Number(body.ttl);
      const allowedTypes = new Set(['A', 'CNAME', 'TXT']);
      if (!validDomain(domain) || !allowedTypes.has(type) || !value || value.length > 1024 || /[\\u0000-\\u001f\\u007f]/.test(value) ||
          (name && !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/i.test(name)) ||
          !Number.isInteger(ttl) || ttl < 60 || ttl > 2147483647) {
        throw new Error('Provide a valid domain, supported DNS record type, record name, value and TTL.');
      }
      if (type === 'A' && isIP(value) !== 4) throw new Error('A records require a valid IPv4 address.');
      if (type === 'CNAME' && !validDomain(value)) throw new Error('CNAME records require a valid target hostname.');
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before adding a DNS record.');
      const existing = await providerFetch(`https://api.vercel.com/v5/domains/${encodeURIComponent(domain)}/records?limit=100`, c.token);
      const rows = Array.isArray(existing.records) ? existing.records as Json[] : Array.isArray(existing) ? existing as Json[] : [];
      const conflicting = rows.some(record => {
        const existingName = String(record.name ?? '');
        const existingType = String(record.type ?? '').toUpperCase();
        if (existingName !== name) return false;
        if (type === 'CNAME' || existingType === 'CNAME') return true;
        if (type === 'A' && existingType === 'A') return true;
        return type === 'TXT' && existingType === 'TXT' && String(value).toLowerCase().startsWith('v=spf1') && String(record.value ?? '').toLowerCase().startsWith('v=spf1');
      });
      if (conflicting) throw new Error('A conflicting DNS record already exists at this name. Inspect existing records before changing DNS.');
      result = await providerFetch(`https://api.vercel.com/v2/domains/${encodeURIComponent(domain)}/records`, c.token, {
        method: 'POST',
        body: JSON.stringify({ type, name, value, ttl, ...(typeof body.comment === 'string' && body.comment.trim() ? { comment: body.comment.replace(/[\\u0000-\\u001f\\u007f]/g, ' ').trim().slice(0, 200) } : {}) }),
      });
    } else if (provider === 'vercel' && action === 'deployment-logs') {
      const deploymentId = typeof body.deploymentId === 'string' ? body.deploymentId.trim() : '';
      const limit = Number.isInteger(body.limit) ? Math.max(1, Math.min(100, Number(body.limit))) : 50;
      if (!deploymentId || !/^[A-Za-z0-9_.-]{1,200}$/.test(deploymentId)) throw new Error('Provide a valid Vercel deployment ID.');
      const raw = await providerFetch(`https://api.vercel.com/v3/deployments/${encodeURIComponent(deploymentId)}/events?limit=${limit}`, c.token);
      const events = Array.isArray(raw) ? raw : Array.isArray(raw.events) ? raw.events as Json[] : [];
      result = { deployment_id: deploymentId, events: events.slice(0, limit).map(event => {
        const textValue = typeof event.text === 'string' ? event.text : typeof event.payload === 'string' ? event.payload : '';
        const redacted = textValue
          .replace(/(authorization\s*[:=]\s*bearer\s+)\S+/gi, '$1[REDACTED]')
          .replace(/((?:token|secret|password|api[_-]?key)\s*[:=]\s*)[^\s,;]+/gi, '$1[REDACTED]');
        return { type: event.type, createdAt: event.createdAt, date: event.date, text: redacted.slice(0, 4000), level: event.level };
      }) };
    } else if (provider === 'vercel' && action === 'project-settings') {
      const projectIdOrName = typeof body.projectIdOrName === 'string' ? body.projectIdOrName.trim() : '';
      if (!/^[A-Za-z0-9_.-]{1,200}$/.test(projectIdOrName)) throw new Error('Provide a valid Vercel project ID or name.');
      const project = await providerFetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectIdOrName)}`, c.token);
      const allowed = ['id','name','framework','rootDirectory','buildCommand','installCommand','devCommand','outputDirectory','nodeVersion','serverlessFunctionRegion','gitRepository','updatedAt'];
      result = Object.fromEntries(allowed.filter(key => project[key] !== undefined).map(key => [key, project[key]]));
    } else if (provider === 'vercel' && action === 'update-project-settings') {
      const projectIdOrName = typeof body.projectIdOrName === 'string' ? body.projectIdOrName.trim() : '';
      const settings = body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings) ? body.settings as Json : null;
      const allowed = new Set(['framework','rootDirectory','buildCommand','installCommand','devCommand','outputDirectory','nodeVersion','serverlessFunctionRegion']);
      if (!/^[A-Za-z0-9_.-]{1,200}$/.test(projectIdOrName) || !settings || !Object.keys(settings).length || Object.keys(settings).some(key => !allowed.has(key))) throw new Error('Provide a project ID/name and only supported build settings: framework, rootDirectory, buildCommand, installCommand, devCommand, outputDirectory, nodeVersion, serverlessFunctionRegion.');
      if (Object.values(settings).some(value => typeof value !== 'string' || value.length > 500)) throw new Error('Project setting values must be strings no longer than 500 characters.');
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before updating Vercel project settings.');
      const updated = await providerFetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectIdOrName)}`, c.token, { method: 'PATCH', body: JSON.stringify(settings) });
      const fields = ['id','name','framework','rootDirectory','buildCommand','installCommand','devCommand','outputDirectory','nodeVersion','serverlessFunctionRegion','updatedAt'];
      result = Object.fromEntries(fields.filter(key => updated[key] !== undefined).map(key => [key, updated[key]]));
    } else if (provider === 'vercel' && (action === 'promote-deployment' || action === 'rollback-deployment')) {
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const deploymentId = typeof body.deploymentId === 'string' ? body.deploymentId.trim() : '';
      if (!/^[A-Za-z0-9_-]{3,200}$/.test(projectId) || !/^[A-Za-z0-9_.-]{1,200}$/.test(deploymentId)) throw new Error('Provide the exact Vercel project ID and deployment ID.');
      if (body.confirm !== true) throw new Error(`Explicit confirmation is required before ${action === 'promote-deployment' ? 'promoting' : 'rolling back'} production traffic.`);
      const deployment = await providerFetch(`https://api.vercel.com/v13/deployments/${encodeURIComponent(deploymentId)}`, c.token);
      if (deployment.projectId !== projectId || deployment.target !== 'production' || deployment.readyState !== 'READY') throw new Error('The deployment must belong to the selected project, be a READY production deployment, and be eligible for this operation.');
      const endpoint = action === 'promote-deployment'
        ? `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/promote/${encodeURIComponent(deploymentId)}`
        : `https://api.vercel.com/v1/projects/${encodeURIComponent(projectId)}/rollback/${encodeURIComponent(deploymentId)}`;
      result = await providerFetch(endpoint, c.token, { method: 'POST', body: JSON.stringify({}) });
    } else if (provider === 'supabase' && action === 'inspect-schema') {
      const projectRef = new URL(c.project_url).hostname.split('.')[0];
      const base = `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`;
      const queries = {
        schemas: "SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN ('pg_catalog','information_schema') AND schema_name NOT LIKE 'pg_toast%' ORDER BY schema_name LIMIT 200",
        tables: "SELECT table_schema, table_name, table_type FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_schema NOT LIKE 'pg_%' ORDER BY table_schema, table_name LIMIT 500",
        columns: "SELECT table_schema, table_name, ordinal_position, column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_schema NOT LIKE 'pg_%' ORDER BY table_schema, table_name, ordinal_position LIMIT 2000",
        policies: "SELECT schemaname AS schema_name, tablename AS table_name, policyname AS policy_name, permissive, roles, cmd, qual, with_check FROM pg_policies WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_%' ORDER BY schemaname, tablename, policyname LIMIT 1000",
        rls: "SELECT n.nspname AS schema_name, c.relname AS table_name, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS force_rls FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_%' ORDER BY n.nspname, c.relname LIMIT 500"
      };
      const entries = await Promise.all(Object.entries(queries).map(async ([key, query]) => [key, await providerFetch(base, c.access_token, { method: 'POST', body: JSON.stringify({ query }) })] as const));
      result = { project_ref: projectRef, inspected_at: new Date().toISOString(), metadata_only: true, ...Object.fromEntries(entries) };
    } else if (provider === 'supabase' && action === 'list-migrations') {
      const projectRef = new URL(c.project_url).hostname.split('.')[0];
      const history = await providerFetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/migrations`, c.access_token);
      result = { project_ref: projectRef, migrations: Array.isArray(history) ? history : history.migrations || [], source: 'Supabase Management API applied migration history' };
    } else if (provider === 'supabase' && action === 'apply-migration') {
      const projectRef = new URL(c.project_url).hostname.split('.')[0];
      const sql = typeof body.sql === 'string' ? body.sql.trim() : '';
      const migrationName = typeof body.migrationName === 'string' ? body.migrationName.trim().slice(0, 120) : '';
      if (!migrationName || !sql || sql.length > 100_000) throw new Error('Provide a migration name and SQL between 1 and 100,000 characters.');
      const digestBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sql));
      const sqlHash = Array.from(new Uint8Array(digestBytes)).map(value => value.toString(16).padStart(2, '0')).join('');
      const auditDb = adminSupabase();
      // Persist intent before contacting Supabase. If this insert fails, no SQL is sent.
      const { data: audit, error: auditInsertError } = await auditDb.from('integration_migration_runs')
        .insert({ user_id: ctx.user.id, integration_id: connection.id, project_ref: projectRef, migration_name: migrationName, sql_sha256: sqlHash, status: 'pending' })
        .select('id').single();
      if (auditInsertError || !audit?.id) throw new ProviderOperationError('The migration audit record could not be created. No SQL was sent to Supabase.', 503);
      try {
        // Supabase Management API executes this using the user's own project access token.
        result = await providerFetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`, c.access_token, { method: 'POST', body: JSON.stringify({ query: sql }) });
      } catch (providerError) {
        const confirmedRejection = providerError instanceof ProviderOperationError && providerError.status >= 400 && providerError.status < 500 && providerError.status !== 408;
        const nextStatus = confirmedRejection ? 'failed' : 'uncertain';
        const { error: auditUpdateError } = await auditDb.from('integration_migration_runs')
          .update({ status: nextStatus, completed_at: new Date().toISOString() }).eq('id', audit.id).eq('user_id', ctx.user.id);
        if (auditUpdateError || !confirmedRejection) {
          return NextResponse.json({ error: 'The migration outcome is uncertain. Its audit record is retained; inspect the provider database and migration history before any retry. Do not rerun automatically.', migration_run_id: audit.id, audit_status: auditUpdateError ? 'pending' : nextStatus }, { status: 502 });
        }
        throw providerError;
      }
      const { error: auditUpdateError } = await auditDb.from('integration_migration_runs')
        .update({ status: 'succeeded', completed_at: new Date().toISOString() }).eq('id', audit.id).eq('user_id', ctx.user.id);
      if (auditUpdateError) {
        return NextResponse.json({ error: 'Supabase accepted the migration, but its completion audit could not be saved. The audit remains pending; inspect migration history before any retry.', migration_run_id: audit.id, audit_status: 'pending' }, { status: 502 });
      }
    } else if (provider === 'vercel' && action === 'deployment-status') {
      const deploymentId = typeof body.deploymentId === 'string' ? body.deploymentId.trim() : '';
      if (!deploymentId || !/^[A-Za-z0-9_.-]{1,200}$/.test(deploymentId)) throw new Error('Provide a valid Vercel deployment ID.');
      result = await providerFetch(`https://api.vercel.com/v13/deployments/${encodeURIComponent(deploymentId)}`, c.token);
    } else if (provider === 'vercel' && action === 'delete-deployment') {
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const deploymentId = typeof body.deploymentId === 'string' ? body.deploymentId.trim() : '';
      if (!/^[A-Za-z0-9_-]{3,200}$/.test(projectId) || !/^[A-Za-z0-9_.-]{1,200}$/.test(deploymentId)) throw new Error('Provide the exact Vercel project ID and deployment ID.');
      const deployment = await providerFetch(`https://api.vercel.com/v13/deployments/${encodeURIComponent(deploymentId)}`, c.token);
      if (deployment.projectId !== projectId) throw new Error('The deployment does not belong to the approved Vercel project.');
      if (deployment.target !== 'preview') throw new Error('Only Vercel preview deployments can be deleted through this operation. Production or unclassified deployments are protected.');
      if (!['READY', 'ERROR', 'CANCELED'].includes(String(deployment.readyState))) throw new Error('Only completed preview deployments in READY, ERROR, or CANCELED state can be deleted.');
      await providerFetch(`https://api.vercel.com/v13/deployments/${encodeURIComponent(deploymentId)}`, c.token, { method: 'DELETE' });
      result = { deleted: true, deployment_id: deploymentId, project_id: projectId, target: deployment.target ?? null, ready_state: deployment.readyState };
    } else if (provider === 'vercel' && action === 'create-project') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const framework = typeof body.framework === 'string' ? body.framework.trim() : '';
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(name)) throw new Error('Project name must use lowercase letters, numbers, and hyphens.');
      if (body.framework !== undefined && (!framework || framework.length > 64)) throw new Error('Framework must be a non-empty identifier no longer than 64 characters.');
      result = await providerFetch('https://api.vercel.com/v10/projects', c.token, { method: 'POST', body: JSON.stringify({ name, ...(framework ? { framework } : {}) }) });
    } else if (provider === 'vercel' && action === 'deploy-git-repo') {
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before starting a Vercel production deployment.');
      const name = typeof body.name === 'string' ? body.name.trim() : ''; const repo = typeof body.repo === 'string' ? body.repo : ''; const ref = typeof body.ref === 'string' ? body.ref : 'main';
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(name) || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[A-Za-z0-9_.\/-]{1,200}$/.test(ref)) throw new Error('Provide a valid project name, owner/repository, and Git reference.');
      result = await providerFetch('https://api.vercel.com/v13/deployments', c.token, { method: 'POST', body: JSON.stringify({ name, gitSource: { type: 'github', repo, ref }, target: 'production' }) });
    } else if (provider === 'github' && action === 'create-repo') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before creating a GitHub repository.');
      if (!/^[A-Za-z0-9_.-]{1,100}$/.test(name)) throw new Error('Repository name may contain letters, numbers, dots, underscores, and hyphens.');
      result = await providerFetch('https://api.github.com/user/repos', c.token, { method: 'POST', headers: { 'User-Agent': 'Braverton', Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: JSON.stringify({ name, private: body.private !== false, auto_init: true, description: typeof body.description === 'string' ? body.description.slice(0, 350) : 'Created with Braverton' }) });
    } else if (provider === 'github' && action === 'create-branch') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const branch = typeof body.branch === 'string' ? body.branch.trim() : '';
      const fromBranchInput = typeof body.from_branch === 'string' && body.from_branch.trim() ? body.from_branch.trim() : '';
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before creating a GitHub branch.');
      const repoPattern = new RegExp('^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$');
      const branchPattern = new RegExp('^(?!/)(?!.*(?:^|/)\\.\\.(?:/|$))[A-Za-z0-9_./-]{1,200}$');
      if (!repoPattern.test(repo) || !branchPattern.test(branch) || (fromBranchInput && !branchPattern.test(fromBranchInput))) throw new Error('Provide a valid repository, new branch name, and source branch.');
      if (!isSafeGithubRef(branch) || (fromBranchInput && !isSafeGithubRef(fromBranchInput))) throw new Error('The branch name or source ref is invalid.');
      const repositoryInfo = await assertGithubRepoWritable(repo, c.token);
      const fromBranch = fromBranchInput || String(repositoryInfo.default_branch || '');
      if (!isSafeGithubRef(fromBranch)) throw new Error('The repository default branch could not be resolved.');
      const source = await providerFetch(`https://api.github.com/repos/${repo}/git/ref/heads/${fromBranch.split('/').map(encodeURIComponent).join('/')}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      const sha = String((source.object as Json | undefined)?.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(sha)) throw new Error('GitHub did not return a valid source branch commit.');
      result = await providerFetch(`https://api.github.com/repos/${repo}/git/refs`, c.token, { method: 'POST', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton', 'X-GitHub-Api-Version': '2022-11-28' }, body: JSON.stringify({ ref: `refs/heads/${branch}`, sha }) });
    } else if (provider === 'github' && action === 'read-file') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const path = typeof body.path === 'string' ? body.path : '';
      const branchInput = typeof body.branch === 'string' ? body.branch : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !isSafeGithubPath(path) || (branchInput && !isSafeGithubRef(branchInput))) throw new Error('Provide a valid repository, safe relative file path, and branch.');
      const repositoryInfo = await providerFetch(`https://api.github.com/repos/${repo}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      const branch = branchInput || String(repositoryInfo.default_branch || '');
      if (!isSafeGithubRef(branch)) throw new Error('The repository default branch could not be resolved.');
      if (isSensitiveGithubPath(path)) throw new Error('Secret and environment files cannot be read through the repository agent.');
      const encodedPath = path.split('/').map(encodeURIComponent).join('/');
      const file = await providerFetch(`https://api.github.com/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX', 'X-GitHub-Api-Version': '2022-11-28' } });
      if (typeof file.content !== 'string' || file.encoding !== 'base64') throw new Error('GitHub returned a directory, binary file, or unsupported file encoding.');
      const decoded = Buffer.from(file.content.replace(/\s/g, ''), 'base64').toString('utf8');
      if (containsGithubSecret(decoded)) throw new Error('The requested file appears to contain credentials or a private key and cannot be returned.');
      if (Buffer.byteLength(decoded, 'utf8') > 256_000) throw new Error('The requested file exceeds the 256 KB read limit.');
      result = { name: file.name, path: file.path, sha: file.sha, size: file.size, branch, content: decoded };
    } else if (provider === 'github' && action === 'commit-status') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const sha = typeof body.sha === 'string' ? body.sha : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[0-9a-f]{40}$/i.test(sha)) throw new Error('Provide a valid repository and full 40-character commit SHA.');
      const [checks, status] = await Promise.all([
        providerFetch(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX', 'X-GitHub-Api-Version': '2022-11-28' } }),
        providerFetch(`https://api.github.com/repos/${repo}/commits/${sha}/status`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX', 'X-GitHub-Api-Version': '2022-11-28' } }),
      ]);
      result = { repo, sha, combined_state: status.state || 'unknown', total_count: Number(checks.total_count || 0), checks: (Array.isArray(checks.check_runs) ? checks.check_runs as Json[] : []).slice(0, 100).map(row => ({ name: row.name, status: row.status, conclusion: row.conclusion, details_url: row.details_url, started_at: row.started_at, completed_at: row.completed_at, output: row.output && typeof row.output === 'object' ? { title: (row.output as Json).title, summary: typeof (row.output as Json).summary === 'string' ? String((row.output as Json).summary).slice(0, 1000) : undefined } : undefined })), statuses: (Array.isArray(status.statuses) ? status.statuses as Json[] : []).slice(0, 100).map(row => ({ context: row.context, state: row.state, description: typeof row.description === 'string' ? row.description.slice(0, 500) : undefined, target_url: row.target_url })) };
    } else if (provider === 'github' && action === 'repository-tree') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const branchInput = typeof body.branch === 'string' ? body.branch : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || (branchInput && !isSafeGithubRef(branchInput))) throw new Error('Provide a valid repository and branch.');
      const repositoryInfo = await providerFetch(`https://api.github.com/repos/${repo}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      const branch = branchInput || String(repositoryInfo.default_branch || '');
      if (!isSafeGithubRef(branch)) throw new Error('The repository default branch could not be resolved.');
      const ref = await providerFetch(`https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' } });
      const treeSha = String((ref.object as Json | undefined)?.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(treeSha)) throw new Error('GitHub branch head could not be resolved.');
      const tree = await providerFetch(`https://api.github.com/repos/${repo}/git/trees/${treeSha}?recursive=1`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' } });
      const entries = (Array.isArray(tree.tree) ? tree.tree as Json[] : []).slice(0, 500).map(item => ({ path: item.path, type: item.type, sha: item.sha, size: item.size }));
      result = { repo, branch, truncated: tree.truncated === true, entries, files: entries.filter(item => item.type === 'blob'), directories: entries.filter(item => item.type === 'tree') };
    } else if (provider === 'github' && action === 'commit-files') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const branch = typeof body.branch === 'string' ? body.branch : '';
      const files = Array.isArray(body.files) ? body.files as Json[] : [];
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[A-Za-z0-9_.\/-]{1,200}$/.test(branch) || files.length < 1 || files.length > 50) throw new Error('Provide a valid repository, branch, and 1–50 files.');
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before committing to the connected repository.');
      const repositoryInfo = await assertGithubRepoWritable(repo, c.token);
      if (typeof repositoryInfo.default_branch === 'string' && branch === repositoryInfo.default_branch) throw new Error('Bram cannot commit directly to the repository default branch. Use a dedicated feature branch.');
      if (!isSafeGithubRef(branch)) throw new Error('Provide a valid feature branch.');
      const seen = new Set<string>();
      const normalized = files.map(file => {
        const path = typeof file.path === 'string' ? file.path : '';
        const content = typeof file.content === 'string' ? file.content : '';
        if (!isSafeGithubPath(path) || content.length > 256_000 || seen.has(path)) throw new Error('A changed file has an invalid path, duplicate path, or exceeds 256 KB.');
        if (isSensitiveGithubPath(path) || containsGithubSecret(content)) throw new Error('Credential, secret, or generated dependency files cannot be committed.');
        seen.add(path);
        const expectedSha = typeof file.expected_sha === 'string' ? file.expected_sha : '';
        return { path, content, expectedSha };
      });
      const head = await providerFetch(`https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' } });
      const parentSha = String((head.object as Json | undefined)?.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(parentSha)) throw new Error('GitHub branch head could not be resolved.');
      const parentCommit = await providerFetch(`https://api.github.com/repos/${repo}/git/commits/${parentSha}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' } });
      const baseTree = String((parentCommit.tree as Json | undefined)?.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(baseTree)) throw new Error('GitHub base tree could not be resolved.');
      for (const file of normalized) {
        const existing = await fetch(`https://api.github.com/repos/${repo}/contents/${file.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
        if (existing.ok) {
          const currentFile = await existing.json() as Json;
          if (!file.expectedSha || currentFile.sha !== file.expectedSha) throw new Error(`Read ${file.path} with github_read_file and pass its current expected_sha before updating it.`);
        } else if (existing.status === 404) {
          if (file.expectedSha) throw new Error(`The file ${file.path} no longer exists; refresh the repository before retrying.`);
        } else throw new ProviderOperationError(`GitHub file lookup failed with HTTP ${existing.status}.`, existing.status, existing.headers.get('retry-after'));
      }
      const tree = await providerFetch(`https://api.github.com/repos/${repo}/git/trees`, c.token, { method: 'POST', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' }, body: JSON.stringify({ base_tree: baseTree, tree: normalized.map(file => ({ path: file.path, mode: '100644', type: 'blob', content: file.content })) }) });
      const treeSha = String(tree.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(treeSha)) throw new Error('GitHub did not return a valid tree ID.');
      const commit = await providerFetch(`https://api.github.com/repos/${repo}/git/commits`, c.token, { method: 'POST', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' }, body: JSON.stringify({ message: typeof body.message === 'string' ? body.message.slice(0, 200) : 'Update files via LeonardX', tree: treeSha, parents: [parentSha] }) });
      const commitSha = String(commit.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(commitSha)) throw new Error('GitHub did not confirm the commit.');
      await providerFetch(`https://api.github.com/repos/${repo}/git/refs/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, c.token, { method: 'PATCH', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' }, body: JSON.stringify({ sha: commitSha, force: false }) });
      result = { committed: true, repo, branch, commit_sha: commitSha, files: normalized.map(file => file.path), commit_url: `https://github.com/${repo}/commit/${commitSha}` };
    } else if (provider === 'github' && action === 'commit-file') {
      const repo = typeof body.repo === 'string' ? body.repo : ''; const path = typeof body.path === 'string' ? body.path : ''; const content = typeof body.content === 'string' ? body.content : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !isSafeGithubPath(path) || content.length > 500_000) throw new Error('Provide a valid owner/repository, safe file path, and content under 500 KB.');
      if (body.confirm !== true) throw new Error('Explicit confirmation is required before committing to the connected repository.');
      const repositoryInfo = await assertGithubRepoWritable(repo, c.token);
      const targetBranch = typeof body.branch === 'string' ? body.branch : '';
      if (!isSafeGithubRef(targetBranch) || targetBranch === repositoryInfo.default_branch) throw new Error('File commits require an explicit non-default feature branch.');
      if (isSensitiveGithubPath(path) || containsGithubSecret(content) || content.includes('\0')) throw new Error('Credential, secret, environment, binary, or generated dependency files cannot be committed.');
      const encodedPath = path.split('/').map(encodeURIComponent).join('/');
      const prior = await fetch(`https://api.github.com/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(targetBranch)}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
      let sha: string | undefined; if (prior.ok) { const data = await prior.json() as Json; if (typeof data.sha === 'string') sha = data.sha; if (body.expected_sha !== sha) throw new Error('Read the complete existing file with github_read_file and pass its current expected_sha before updating it.'); } else if (prior.status === 404) { if (body.expected_sha) throw new Error('The file no longer exists; refresh the repository before retrying.'); } else throw new ProviderOperationError(`GitHub file lookup failed with HTTP ${prior.status}.`, prior.status, prior.headers.get('retry-after'));
      result = await providerFetch(`https://api.github.com/repos/${repo}/contents/${encodedPath}`, c.token, { method: 'PUT', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LeonardX', 'X-GitHub-Api-Version': '2022-11-28' }, body: JSON.stringify({ message: typeof body.message === 'string' ? body.message.slice(0, 200) : `Update ${path} via LeonardX`, content: Buffer.from(content, 'utf8').toString('base64'), ...(sha ? { sha } : {}), ...(typeof body.branch === 'string' ? { branch: body.branch } : {}) }) });
    } else if (provider === 'github' && action === 'repositories') {
      const response = await providerFetch('https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member', c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton', 'X-GitHub-Api-Version': '2022-11-28' } });
      result = { repositories: (Array.isArray(response) ? response as Json[] : []).slice(0, 100).map(row => ({ full_name: row.full_name, name: row.name, description: typeof row.description === 'string' ? row.description.slice(0, 300) : null, private: row.private === true, default_branch: row.default_branch, permissions: row.permissions && typeof row.permissions === 'object' ? { pull: (row.permissions as Json).pull === true, push: (row.permissions as Json).push === true, admin: (row.permissions as Json).admin === true } : undefined, html_url: row.html_url, updated_at: row.updated_at })) };
    } else if (provider === 'github' && action === 'commit-history') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const branch = typeof body.branch === 'string' ? body.branch : undefined;
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || (branch && !/^[A-Za-z0-9_.\/-]{1,200}$/.test(branch))) throw new Error('Provide a valid repository and optional branch.');
      const url = new URL(`https://api.github.com/repos/${repo}/commits`);
      url.searchParams.set('per_page', '30'); if (branch) url.searchParams.set('sha', branch);
      const response = await providerFetch(url.toString(), c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton', 'X-GitHub-Api-Version': '2022-11-28' } });
      result = { repo, commits: (Array.isArray(response) ? response as Json[] : []).slice(0, 30).map(row => ({ sha: row.sha, message: ((row.commit as Json | undefined)?.message || '').toString().slice(0, 1000), author: ((row.commit as Json | undefined)?.author as Json | undefined)?.name, date: ((row.commit as Json | undefined)?.author as Json | undefined)?.date, html_url: row.html_url })) };
    } else if (provider === 'github' && action === 'branch-list') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('Provide a valid owner/repository.');
      const response = await providerFetch(`https://api.github.com/repos/${repo}/branches?per_page=100`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      result = { repo, branches: (Array.isArray(response) ? response as Json[] : []).map(row => ({ name: row.name, protected: row.protected === true, commit_sha: (row.commit as Json | undefined)?.sha })).slice(0, 100) };
    } else if (provider === 'github' && action === 'pull-requests') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const state = ['open','closed','all'].includes(String(body.state)) ? String(body.state) : 'open';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('Provide a valid owner/repository.');
      const response = await providerFetch(`https://api.github.com/repos/${repo}/pulls?state=${state}&per_page=50`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      result = { repo, pull_requests: (Array.isArray(response) ? response as Json[] : []).map(row => ({ number: row.number, title: row.title, state: row.state, draft: row.draft === true, head: (row.head as Json | undefined)?.ref, base: (row.base as Json | undefined)?.ref, head_sha: (row.head as Json | undefined)?.sha, html_url: row.html_url })).slice(0, 50) };
    } else if (provider === 'github' && action === 'compare-refs') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const base = typeof body.base === 'string' ? body.base : '';
      const head = typeof body.head === 'string' ? body.head : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !isSafeGithubRef(base) || !isSafeGithubRef(head)) throw new Error('Provide a valid repository and two safe Git refs.');
      const comparison = await providerFetch(`https://api.github.com/repos/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      result = { repo, base, head, status: comparison.status, ahead_by: comparison.ahead_by, behind_by: comparison.behind_by, total_commits: comparison.total_commits, files: (Array.isArray(comparison.files) ? comparison.files as Json[] : []).slice(0, 100).map(file => ({ filename: file.filename, status: file.status, additions: file.additions, deletions: file.deletions, changes: file.changes, previous_filename: file.previous_filename })) };
    } else if (provider === 'github' && action === 'pull-request-details') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const number = Number(body.number);
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !Number.isSafeInteger(number) || number < 1) throw new Error('Provide a valid repository and pull request number.');
      const pr = await providerFetch(`https://api.github.com/repos/${repo}/pulls/${number}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      result = { number: pr.number, title: pr.title, body: typeof pr.body === 'string' ? pr.body.slice(0, 12000) : '', state: pr.state, draft: pr.draft === true, merged: pr.merged === true, mergeable: pr.mergeable, head: (pr.head as Json | undefined)?.ref, head_sha: (pr.head as Json | undefined)?.sha, base: (pr.base as Json | undefined)?.ref, base_sha: (pr.base as Json | undefined)?.sha, changed_files: pr.changed_files, additions: pr.additions, deletions: pr.deletions, html_url: pr.html_url, created_at: pr.created_at, updated_at: pr.updated_at };
    } else if (provider === 'github' && action === 'pull-request-files') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const number = Number(body.number);
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !Number.isSafeInteger(number) || number < 1) throw new Error('Provide a valid repository and pull request number.');
      const files = await providerFetch(`https://api.github.com/repos/${repo}/pulls/${number}/files?per_page=100`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      result = { repo, number, files: (Array.isArray(files) ? files as Json[] : []).slice(0, 100).map(file => ({ filename: file.filename, status: file.status, additions: file.additions, deletions: file.deletions, changes: file.changes, previous_filename: file.previous_filename, patch: typeof file.patch === 'string' ? file.patch.slice(0, 12000) : null })) };
    } else if (provider === 'github' && action === 'actions-runs') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const branch = typeof body.branch === 'string' ? body.branch : '';
      const headSha = typeof body.head_sha === 'string' ? body.head_sha : '';
      const status = typeof body.status === 'string' ? body.status : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || (branch && !isSafeGithubRef(branch)) || (headSha && !/^[0-9a-f]{40}$/i.test(headSha)) || (status && !['queued','in_progress','completed'].includes(status))) throw new Error('Provide a valid repository and optional branch, commit SHA, or workflow status.');
      const url = new URL(`https://api.github.com/repos/${repo}/actions/runs`);
      url.searchParams.set('per_page', '30');
      if (branch) url.searchParams.set('branch', branch);
      if (headSha) url.searchParams.set('head_sha', headSha);
      if (status) url.searchParams.set('status', status);
      const runs = await providerFetch(url.toString(), c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      result = { repo, total_count: runs.total_count, workflow_runs: (Array.isArray(runs.workflow_runs) ? runs.workflow_runs as Json[] : []).slice(0, 30).map(run => ({ id: run.id, name: run.name, workflow_id: run.workflow_id, head_branch: run.head_branch, head_sha: run.head_sha, status: run.status, conclusion: run.conclusion, run_number: run.run_number, html_url: run.html_url, created_at: run.created_at, updated_at: run.updated_at })) };
    } else if (provider === 'github' && action === 'commit-diff') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const sha = typeof body.sha === 'string' ? body.sha : '';
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[0-9a-f]{40}$/i.test(sha)) throw new Error('Provide a valid repository and full commit SHA.');
      const response = await fetch(`https://api.github.com/repos/${repo}/commits/${sha}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github.v3.diff', 'User-Agent': 'Braverton' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new ProviderOperationError(`GitHub commit diff failed with HTTP ${response.status}.`, response.status, response.headers.get('retry-after'));
      const diff = await response.text();
      if (diff.length > 300_000) throw new Error('Commit diff exceeds the 300 KB inspection limit.');
      result = { repo, sha, diff };
    } else if (provider === 'github' && action === 'pull-request-diff') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const number = Number(body.number);
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !Number.isSafeInteger(number) || number < 1) throw new Error('Provide a valid repository and pull request number.');
      const response = await fetch(`https://api.github.com/repos/${repo}/pulls/${number}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github.v3.diff', 'User-Agent': 'Braverton' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new ProviderOperationError(`GitHub pull request diff failed with HTTP ${response.status}.`, response.status, response.headers.get('retry-after'));
      const diff = await response.text();
      if (diff.length > 300_000) throw new Error('Pull request diff exceeds the 300 KB inspection limit.');
      result = { repo, number, diff };
    } else if (provider === 'github' && action === 'create-pull-request') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const head = typeof body.head === 'string' ? body.head : '';
      const base = typeof body.base === 'string' ? body.base : '';
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 250) : '';
      const description = typeof body.body === 'string' ? body.body.slice(0, 20000) : '';
      if (body.confirm !== true) throw new Error('Creating a pull request requires confirm=true after reviewing the branch and target.');
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[A-Za-z0-9_.\/-]{1,200}$/.test(head) || !/^[A-Za-z0-9_.\/-]{1,200}$/.test(base) || !title) throw new Error('Provide a valid repository, head branch, base branch, and title.');
      const created = await providerFetch(`https://api.github.com/repos/${repo}/pulls`, c.token, { method: 'POST', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, body: JSON.stringify({ title, head, base, body: description, draft: body.draft === true }) });
      result = { number: created.number, title: created.title, state: created.state, draft: created.draft, head: (created.head as Json | undefined)?.ref, base: (created.base as Json | undefined)?.ref, html_url: created.html_url };
    } else if (provider === 'github' && action === 'update-pull-request') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const number = Number(body.number);
      if (body.confirm !== true) throw new Error('Updating a pull request requires confirm=true after reviewing the exact metadata changes.');
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !Number.isSafeInteger(number) || number < 1) throw new Error('Provide a valid repository and pull request number.');
      const patch: Json = {};
      if (typeof body.title === 'string') patch.title = body.title.trim().slice(0, 250);
      if (typeof body.body === 'string') patch.body = body.body.slice(0, 20000);
      if (typeof body.base === 'string') patch.base = body.base;
      if (body.state === 'open' || body.state === 'closed') patch.state = body.state;
      if (!Object.keys(patch).length) throw new Error('Provide at least one pull request field to update.');
      const updated = await providerFetch(`https://api.github.com/repos/${repo}/pulls/${number}`, c.token, { method: 'PATCH', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, body: JSON.stringify(patch) });
      result = { number: updated.number, title: updated.title, state: updated.state, head: (updated.head as Json | undefined)?.ref, base: (updated.base as Json | undefined)?.ref, html_url: updated.html_url };
    } else if (provider === 'github' && action === 'apply-changes') {
      const repo = typeof body.repo === 'string' ? body.repo : '';
      const branch = typeof body.branch === 'string' ? body.branch : '';
      const operations = Array.isArray(body.operations) ? body.operations as Json[] : [];
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !/^[A-Za-z0-9_.\/-]{1,200}$/.test(branch) || /^(main|master)$/i.test(branch) || branch.split('/').some(part => part === '.' || part === '..') || branch.includes('//') || branch.endsWith('/') || branch.endsWith('.') || operations.length < 1 || operations.length > 50) throw new Error('Repository changes require a valid non-default feature branch and 1–50 file operations.');
      const repositoryInfo = await assertGithubRepoWritable(repo, c.token);
      if (typeof repositoryInfo.default_branch === 'string' && repositoryInfo.default_branch === branch) throw new Error('Bram cannot write directly to this repository default branch. Create or select a dedicated feature branch.');
      if (body.confirm !== true) throw new Error('Repository file mutations require confirm=true after the proposed diff is reviewed.');
      const pathPattern = isSafeGithubPath;
      const seen = new Set<string>();
      const normalized = operations.map(operation => {
        const kind = String(operation.operation || '');
        const path = typeof operation.path === 'string' ? operation.path : '';
        const previousPath = typeof operation.previous_path === 'string' ? operation.previous_path : '';
        const content = typeof operation.content === 'string' ? operation.content : '';
        if (!['create','update','delete','rename'].includes(kind) || !pathPattern(path) || seen.has(path) || (kind === 'rename' && (!pathPattern(previousPath) || previousPath === path || seen.has(previousPath)))) throw new Error('A file operation has an invalid type, path, or duplicate path.');
        if (isSensitiveGithubPath(path) || containsGithubSecret(content) || content.includes('\0')) throw new Error('Credential, secret, binary, or generated dependency files cannot be changed.');
        if ((kind === 'create' || kind === 'update') && content.length > 256_000) throw new Error('A file exceeds the 256 KB text limit.');
        if ((kind === 'update' || kind === 'delete' || kind === 'rename') && !/^[0-9a-f]{40}$/i.test(String(operation.expected_sha || ''))) throw new Error('Updates, deletions, and renames require the current file blob SHA from a fresh read.');
        seen.add(path); if (kind === 'rename') seen.add(previousPath);
        return { kind, path, previousPath, content, expectedSha: String(operation.expected_sha || '') };
      });
      const headResponse = await providerFetch(`https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      const parentSha = String((headResponse.object as Json | undefined)?.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(parentSha)) throw new Error('GitHub branch head could not be resolved.');
      const parentCommit = await providerFetch(`https://api.github.com/repos/${repo}/git/commits/${parentSha}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      const baseTree = String((parentCommit.tree as Json | undefined)?.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(baseTree)) throw new Error('GitHub base tree could not be resolved.');
      const treeEntries: Json[] = [];
      const changedPaths: string[] = [];
      const lookup = async (path: string) => {
        const response = await fetch(`https://api.github.com/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
        if (response.status === 404) return null;
        if (!response.ok) throw new ProviderOperationError(`GitHub file lookup failed with HTTP ${response.status}.`);
        return await response.json() as Json;
      };
      for (const operation of normalized) {
        if (operation.kind === 'create') {
          if (await lookup(operation.path)) throw new Error(`Cannot create ${operation.path}: the path already exists on the target branch.`);
          treeEntries.push({ path: operation.path, mode: '100644', type: 'blob', content: operation.content });
          changedPaths.push(operation.path);
          continue;
        }
        const sourcePath = operation.kind === 'rename' ? operation.previousPath : operation.path;
        const existing = await lookup(sourcePath);
        if (!existing || existing.type !== 'file' || typeof existing.sha !== 'string' || existing.sha !== operation.expectedSha) throw new Error(`The source file ${sourcePath} changed since it was read. Refresh it before retrying.`);
        if (operation.kind === 'update') treeEntries.push({ path: operation.path, mode: '100644', type: 'blob', content: operation.content });
        if (operation.kind === 'delete' || operation.kind === 'rename') treeEntries.push({ path: sourcePath, mode: '100644', type: 'blob', sha: null });
        if (operation.kind === 'rename') {
          if (await lookup(operation.path)) throw new Error(`Cannot rename to ${operation.path}: the destination already exists.`);
          if (typeof existing.content !== 'string' || existing.encoding !== 'base64') throw new Error('Rename requires a readable UTF-8 text file.');
          const renamedContent = Buffer.from(existing.content.replace(/\s/g, ''), 'base64').toString('utf8');
          operation.content = renamedContent;
          if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9_-]{24,}|AKIA[0-9A-Z]{16})\b/.test(renamedContent)) throw new Error('The file contains credentials or a private key and cannot be renamed by Bram.');
          treeEntries.push({ path: operation.path, mode: '100644', type: 'blob', content: renamedContent });
          changedPaths.push(`renamed: ${sourcePath} -> ${operation.path}`);
        } else changedPaths.push(operation.kind === 'delete' ? `deleted: ${operation.path}` : operation.path);
      }
      const tree = await providerFetch(`https://api.github.com/repos/${repo}/git/trees`, c.token, { method: 'POST', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, body: JSON.stringify({ base_tree: baseTree, tree: treeEntries }) });
      const treeSha = String(tree.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(treeSha)) throw new Error('GitHub did not return a valid tree ID.');
      const commit = await providerFetch(`https://api.github.com/repos/${repo}/git/commits`, c.token, { method: 'POST', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, body: JSON.stringify({ message: typeof body.message === 'string' ? body.message.slice(0, 200) : 'Apply repository changes via Braverton', tree: treeSha, parents: [parentSha] }) });
      const commitSha = String(commit.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(commitSha)) throw new Error('GitHub did not confirm the commit.');
      const current = await providerFetch(`https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      if (String((current.object as Json | undefined)?.sha || '') !== parentSha) throw new Error('The target branch advanced during the edit. No ref update was attempted; refresh the branch and reapply the changes.');
      await providerFetch(`https://api.github.com/repos/${repo}/git/refs/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, c.token, { method: 'PATCH', headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, body: JSON.stringify({ sha: commitSha, force: false }) });
      const verifiedRef = await providerFetch(`https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, c.token, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' } });
      if (String((verifiedRef.object as Json | undefined)?.sha || '') !== commitSha) throw new ProviderOperationError('GitHub accepted the ref update but read-back verification did not match the new commit.');
      const verification = await Promise.all(normalized.map(async operation => {
        const targetPath = operation.path;
        const response = await fetch(`https://api.github.com/repos/${repo}/contents/${targetPath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
        if (operation.kind === 'delete') return { path: targetPath, verified: response.status === 404 };
        if (!response.ok) return { path: targetPath, verified: false };
        const file = await response.json() as Json;
        if (typeof file.content !== 'string' || file.encoding !== 'base64') return { path: targetPath, verified: false };
        const actual = Buffer.from(file.content.replace(/\s/g, ''), 'base64').toString('utf8');
        const destinationMatches = actual === operation.content;
        if (operation.kind !== 'rename') return { path: targetPath, verified: destinationMatches };
        const sourceResponse = await fetch(`https://api.github.com/repos/${repo}/contents/${operation.previousPath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
        return { path: targetPath, verified: destinationMatches && sourceResponse.status === 404, source_removed: sourceResponse.status === 404 };
      }));
      if (verification.some(item => !item.verified)) throw new ProviderOperationError('The commit was pushed, but one or more file contents did not pass GitHub read-back verification.');
      result = { committed: true, pushed: true, verified: true, repo, branch, parent_sha: parentSha, commit_sha: commitSha, changed_files: changedPaths, verification, commit_url: `https://github.com/${repo}/commit/${commitSha}` };
    } else {
      return NextResponse.json({ error: `The ${provider}/${action} operation is not implemented.`, supportedActions: supportedActions(provider) }, { status: 501 });
    }
    return NextResponse.json({ ok: true, provider, action, result }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const status = error instanceof ProviderOperationError ? error.status : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Integration operation failed.', ...(error instanceof ProviderOperationError && error.retryAfter ? { retry_after: error.retryAfter } : {}) }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
function supportedActions(provider: CustomerProvider) {
  const actions: Partial<Record<CustomerProvider, string[]>> = { github: ['create-repo','create-branch','read-file','repository-tree','commit-file','commit-files','commit-status','repositories','commit-history','branch-list','pull-requests','pull-request-diff','commit-diff','compare-refs','pull-request-details','pull-request-files','actions-runs','create-pull-request','update-pull-request','apply-changes'], vercel: ['create-project','deploy-git-repo','deployment-status','delete-deployment','project-domains','domain-readiness','dns-records','add-project-domain','verify-project-domain','create-dns-record'], supabase: ['apply-migration'], firebase: ['project','firestore-document'], youtube: ['channel','analytics'], meta: ['pages','page-insights','send-message'], whatsapp_business: ['send'] };
  return actions[provider] || [];
}
