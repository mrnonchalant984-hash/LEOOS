import { adminSupabase } from '@/lib/auth';
import { getBoundGitHubAppInstallationId, openConnectionConfig } from '@/lib/integrations/customer-connections';
import { verifyProviderCredential } from '@/lib/integrations/provider-verification';
import { getGitHubAppInstallationTokenForId } from '@/lib/mcp/github-app-auth';

export type ChatIntegrationProvider = {
  provider: 'github' | 'vercel' | 'supabase';
  status: 'connected' | 'missing' | 'needs_attention';
  connected: boolean;
  accountName: string | null;
  source: 'customer_account' | 'braverton_managed' | null;
  required: boolean;
  connectAction: 'github_app' | 'vercel_oauth' | 'supabase_credentials';
};

async function verifyVercelToken(token: string) {
  try {
    const response = await fetch('https://api.vercel.com/v2/user', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { connected: false, accountName: null as string | null };
    const body = await response.json() as Record<string, unknown>;
    const user = body.user && typeof body.user === 'object' ? body.user as Record<string, unknown> : body;
    const accountName = typeof user.username === 'string' ? user.username : typeof user.name === 'string' ? user.name : typeof user.email === 'string' ? user.email : null;
    return { connected: true, accountName };
  } catch { return { connected: false, accountName: null as string | null }; }
}

export async function getChatIntegrationStatus(userId: string, requestedProjectId?: string | null) {
  const db = adminSupabase();
  const [{ data: rows, error }, projectResult] = await Promise.all([
    db.from('user_integrations').select('provider,label,status,metadata,credential_ciphertext,created_at')
      .eq('user_id', userId).in('provider', ['github', 'vercel', 'supabase'])
      .order('created_at', { ascending: false }).limit(30),
    requestedProjectId
      ? db.from('projects').select('id,project_name').eq('id', requestedProjectId).eq('user_id', userId).maybeSingle()
      : db.from('projects').select('id,project_name').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (error || projectResult.error) throw new Error('Your provider connections or project ownership could not be verified.');
  const latest = new Map<string, Record<string, unknown>>();
  for (const row of rows || []) if (!latest.has(row.provider)) latest.set(row.provider, row as unknown as Record<string, unknown>);

  let project = projectResult.data ? { id: projectResult.data.id, name: projectResult.data.project_name } : null;
  let websiteProject: Record<string, unknown> | null = null;
  if (project) {
    const { data, error: websiteError } = await db.from('website_projects').select('requirements,business_name')
      .eq('source_project_id', project.id).eq('owner_user_id', userId).maybeSingle();
    if (websiteError) throw new Error('Project integration requirements could not be verified.');
    websiteProject = data as Record<string, unknown> | null;
  } else if (requestedProjectId) {
    const { data, error: websiteError } = await db.from('website_projects').select('source_project_id,business_name,requirements')
      .eq('id', requestedProjectId).eq('owner_user_id', userId).maybeSingle();
    if (websiteError) throw new Error('Project integration requirements could not be verified.');
    websiteProject = data as Record<string, unknown> | null;
    if (typeof websiteProject?.source_project_id === 'string') {
      const { data: sourceProject, error: sourceError } = await db.from('projects').select('id,project_name')
        .eq('id', websiteProject.source_project_id).eq('user_id', userId).maybeSingle();
      if (sourceError) throw new Error('Project ownership could not be verified.');
      if (sourceProject) project = { id: sourceProject.id, name: sourceProject.project_name || String(websiteProject.business_name || '') };
    }
  }
  const requirementsText = JSON.stringify(websiteProject?.requirements || {}).toLowerCase();
  const supabaseRequired = /\bsupabase\b/.test(requirementsText);

  const github = latest.get('github');
  const githubMeta = github?.metadata && typeof github.metadata === 'object' ? github.metadata as Record<string, unknown> : {};
  let githubConnected = false;
  if (github?.status === 'verified' && githubMeta.auth_method === 'github_app' && github.credential_ciphertext) {
    try {
      const config = openConnectionConfig(String(github.credential_ciphertext));
      const installationId = getBoundGitHubAppInstallationId(config, githubMeta);
      const accountLogin = typeof githubMeta.account_login === 'string' ? githubMeta.account_login : '';
      const accountType = githubMeta.account_type === 'Organization' ? 'Organization' : 'User';
      await getGitHubAppInstallationTokenForId(installationId, { login: accountLogin, type: accountType });
      githubConnected = true;
    } catch { githubConnected = false; }
  }

  const vercel = latest.get('vercel');
  let vercelConnected = false;
  let vercelSource: 'customer_account' | 'braverton_managed' | null = null;
  let vercelName: string | null = null;
  if (vercel?.status === 'verified' && vercel.credential_ciphertext) {
    try {
      const config = openConnectionConfig(String(vercel.credential_ciphertext));
      const verification = await verifyVercelToken(config.token);
      vercelConnected = verification.connected;
      if (vercelConnected) { vercelSource = 'customer_account'; vercelName = verification.accountName || (typeof vercel.label === 'string' ? vercel.label : null); }
    } catch { vercelConnected = false; }
  }
  if (!vercelConnected && process.env.VERCEL_TOKEN?.trim()) {
    const verification = await verifyVercelToken(process.env.VERCEL_TOKEN.trim());
    vercelConnected = verification.connected;
    if (vercelConnected) { vercelSource = 'braverton_managed'; vercelName = verification.accountName || 'Braverton managed Vercel'; }
  }

  const supabase = latest.get('supabase');
  let supabaseConnected = false;
  if (supabase?.status === 'verified' && supabase.credential_ciphertext) {
    try { supabaseConnected = (await verifyProviderCredential('supabase', openConnectionConfig(String(supabase.credential_ciphertext)))).status === 'verified'; }
    catch { supabaseConnected = false; }
  }

  const providers: ChatIntegrationProvider[] = [
    { provider: 'github', status: githubConnected ? 'connected' : github ? 'needs_attention' : 'missing', connected: githubConnected, accountName: githubConnected && typeof githubMeta.account_login === 'string' ? githubMeta.account_login : null, source: githubConnected ? 'customer_account' : null, required: true, connectAction: 'github_app' },
    { provider: 'vercel', status: vercelConnected ? 'connected' : vercel ? 'needs_attention' : 'missing', connected: vercelConnected, accountName: vercelName, source: vercelSource, required: true, connectAction: 'vercel_oauth' },
    { provider: 'supabase', status: supabaseConnected ? 'connected' : supabase ? 'needs_attention' : 'missing', connected: supabaseConnected, accountName: supabaseConnected && supabase?.credential_ciphertext ? (() => { try { const config = openConnectionConfig(String(supabase.credential_ciphertext)); return new URL(config.project_url).hostname.split('.')[0] || (typeof supabase.label === 'string' ? supabase.label : null); } catch { return typeof supabase?.label === 'string' ? supabase.label : null; } })() : null, source: supabaseConnected ? 'customer_account' : null, required: supabaseRequired, connectAction: 'supabase_credentials' },
  ];
  return {
    checkedAt: new Date().toISOString(), project, providers,
    needsConnectionCard: providers.some(provider => !provider.connected),
    canDeploy: githubConnected && vercelConnected && (!supabaseRequired || supabaseConnected) && Boolean(project),
  };
}
