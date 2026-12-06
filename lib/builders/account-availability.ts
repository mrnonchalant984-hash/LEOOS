import { adminSupabase } from '@/lib/auth';
import { getBuilderAvailability, type BuilderAvailability } from '@/lib/builders/providers';
import type { ProjectType } from '@/lib/pricing';

/** Check the exact credentials build-deploy consumes. GitHub website builds
 * require a verified customer Braverton GitHub App installation; legacy OAuth
 * and a platform PAT do not satisfy that requirement. Vercel may use either a
 * verified customer connection or the Braverton-managed VERCEL_TOKEN.
 */
export async function getAccountBuilderAvailability(
  projectType: ProjectType,
  userId: string,
  environment: NodeJS.ProcessEnv = process.env,
): Promise<BuilderAvailability> {
  const base = getBuilderAvailability(projectType, environment);
  if (!['website', 'web_app', 'saas'].includes(projectType)) return base;

  let githubAppConnected = false;
  let vercelUserConnected = false;
  try {
    const { data, error } = await adminSupabase().from('user_integrations')
      .select('provider,status,metadata,created_at')
      .eq('user_id', userId)
      .in('provider', ['github', 'vercel'])
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) throw error;
    const latest = new Map<string, Record<string, unknown>>();
    for (const row of data || []) if (!latest.has(row.provider)) latest.set(row.provider, row as unknown as Record<string, unknown>);
    const github = latest.get('github');
    const githubMetadata = github?.metadata && typeof github.metadata === 'object' ? github.metadata as Record<string, unknown> : {};
    githubAppConnected = github?.status === 'verified' && githubMetadata.auth_method === 'github_app'
      && typeof githubMetadata.account_login === 'string' && githubMetadata.account_login.length > 0;
    vercelUserConnected = latest.get('vercel')?.status === 'verified';
  } catch {
    return { ...base, status: 'not_configured', requiredEnvironment: [...new Set([...base.requiredEnvironment.filter(name => !['GITHUB_TOKEN', 'VERCEL_TOKEN'].includes(name)), 'GITHUB_APP_INSTALLATION'])], message: 'GitHub App and Vercel account readiness could not be verified. Retry the connection check.' };
  }

  const missing = base.requiredEnvironment.filter(name =>
    !['GITHUB_TOKEN', 'VERCEL_TOKEN'].includes(name) && !environment[name]?.trim()
  );
  if (!githubAppConnected) missing.push('GITHUB_APP_INSTALLATION');
  if (!vercelUserConnected && !environment.VERCEL_TOKEN?.trim()) missing.push('VERCEL_TOKEN');

  return {
    ...base,
    status: missing.length ? 'not_configured' : 'ready',
    requiredEnvironment: [...new Set(missing)],
    ...(missing.length
      ? { message: `Connect and verify the Braverton GitHub App installation${!vercelUserConnected && !environment.VERCEL_TOKEN?.trim() ? ' and a Vercel account (or configure Braverton-managed VERCEL_TOKEN)' : ''}. Missing readiness: ${[...new Set(missing)].join(', ')}.` }
      : { message: undefined }),
  };
}
