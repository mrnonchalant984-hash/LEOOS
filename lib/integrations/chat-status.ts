import { adminSupabase } from '@/lib/auth';

export type ChatIntegrationProvider = {
  provider: 'github' | 'vercel' | 'supabase';
  status: 'connected' | 'missing' | 'needs_attention';
  connected: boolean;
  accountName: string | null;
  source: 'customer_account' | 'braverton_managed' | null;
  required: boolean;
  connectAction: 'github_app' | 'vercel_oauth' | 'supabase_credentials';
};

export async function getChatIntegrationStatus(userId: string, requestedProjectId?: string | null) {
  const db = adminSupabase();
  const [{ data: rows, error }, { data: projectRows, error: projectError }] = await Promise.all([
    db.from('user_integrations').select('provider,label,status,metadata,created_at')
      .eq('user_id', userId).in('provider', ['github', 'vercel', 'supabase'])
      .order('created_at', { ascending: false }).limit(30),
    requestedProjectId
      ? db.from('projects').select('id,project_name').eq('id', requestedProjectId).eq('user_id', userId).limit(1)
      : db.from('projects').select('id,project_name').eq('user_id', userId).order('created_at', { ascending: false }).limit(1),
  ]);
  if (error || projectError) throw new Error('Your provider connections or project ownership could not be verified.');
  const latest = new Map<string, Record<string, unknown>>();
  for (const row of rows || []) if (!latest.has(row.provider)) latest.set(row.provider, row as unknown as Record<string, unknown>);
  const github = latest.get('github');
  const githubMeta = github?.metadata && typeof github.metadata === 'object' ? github.metadata as Record<string, unknown> : {};
  const githubIsApp = github?.status === 'verified' && githubMeta.auth_method === 'github_app';
  const vercel = latest.get('vercel');
  const supabase = latest.get('supabase');
  const vercelPlatform = Boolean(process.env.VERCEL_TOKEN?.trim());
  const providers: ChatIntegrationProvider[] = [
    {
      provider: 'github',
      status: githubIsApp ? 'connected' : github ? 'needs_attention' : 'missing',
      connected: Boolean(githubIsApp),
      accountName: githubIsApp && typeof githubMeta.account_login === 'string' ? githubMeta.account_login : null,
      source: githubIsApp ? 'customer_account' : null,
      required: true,
      connectAction: 'github_app',
    },
    {
      provider: 'vercel',
      status: vercel?.status === 'verified' || vercelPlatform ? 'connected' : vercel ? 'needs_attention' : 'missing',
      connected: vercel?.status === 'verified' || vercelPlatform,
      accountName: vercelPlatform && vercel?.status !== 'verified' ? 'Braverton managed Vercel' : typeof vercel?.label === 'string' ? vercel.label : null,
      source: vercel?.status === 'verified' ? 'customer_account' : vercelPlatform ? 'braverton_managed' : null,
      required: true,
      connectAction: 'vercel_oauth',
    },
    {
      provider: 'supabase',
      status: supabase?.status === 'verified' ? 'connected' : supabase ? 'needs_attention' : 'missing',
      connected: supabase?.status === 'verified',
      accountName: typeof supabase?.label === 'string' && supabase.status === 'verified' ? supabase.label : null,
      source: supabase?.status === 'verified' ? 'customer_account' : null,
      required: false,
      connectAction: 'supabase_credentials',
    },
  ];
  const project = projectRows?.[0] ? { id: projectRows[0].id, name: projectRows[0].project_name } : null;
  return {
    checkedAt: new Date().toISOString(),
    project,
    providers,
    needsConnectionCard: providers.some(provider => !provider.connected),
    canDeploy: providers.find(provider => provider.provider === 'github')!.connected
      && providers.find(provider => provider.provider === 'vercel')!.connected
      && Boolean(project),
  };
}
