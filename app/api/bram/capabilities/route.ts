import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { getEffectiveUserPlan } from '@/lib/plan-access';
import { getAccountBuilderAvailability } from '@/lib/builders/account-availability';
import type { ProjectType } from '@/lib/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CapabilityStatus = 'available' | 'partial' | 'unavailable' | 'not_connected';
type Capability = { status: CapabilityStatus; detail: string; count?: number; actions?: string[] };

async function countOwned(table: string, userId: string, ownerColumn = 'user_id'): Promise<number | null> {
  try {
    const { count, error } = await adminSupabase().from(table).select('id', { count: 'exact', head: true }).eq(ownerColumn, userId);
    return error ? null : (count || 0);
  } catch { return null; }
}

export async function GET(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const db = adminSupabase();
  const [projects, websites, chats, research, mcp, integrations, builderResults] = await Promise.all([
    countOwned('projects', auth.user.id),
    countOwned('website_projects', auth.user.id, 'owner_user_id'),
    countOwned('chats_v2', auth.user.id),
    countOwned('research_reports', auth.user.id),
    countOwned('mcp_remote_servers', auth.user.id),
    (async () => {
      try {
        const { data, error } = await db.from('user_integrations').select('provider,status,scopes').eq('user_id', auth.user.id).limit(100);
        return error ? null : (data || []);
      } catch { return null; }
    })(),
    Promise.all((['website', 'web_app', 'saas'] as ProjectType[]).map(async type => [type, await getAccountBuilderAvailability(type, auth.user.id)] as const)),
  ]);

  const databaseAvailable = [projects, websites, chats, research, mcp, integrations].some(value => value !== null);
  const verified = new Set((integrations || []).filter(row => row.status === 'verified').map(row => row.provider));
  const mcpStatus: CapabilityStatus = mcp === null ? 'unavailable' : mcp > 0 ? 'available' : 'not_connected';
  const githubStatus: CapabilityStatus = integrations === null ? 'unavailable' : verified.has('github') ? 'available' : 'not_connected';
  const vercelStatus: CapabilityStatus = integrations === null ? 'unavailable' : verified.has('vercel') ? 'available' : 'not_connected';
  const builders = Object.fromEntries(builderResults.map(([type, value]) => [type, {
    status: value.status === 'ready' ? 'available' : value.status === 'not_configured' ? 'not_connected' : 'unavailable',
    detail: value.message || (value.status === 'ready' ? 'A build provider is ready for this account.' : 'A compatible build provider is not currently ready.'),
  }]));

  const capabilities: Record<string, Capability> = {
    authentication: { status: 'available', detail: 'This request is authenticated as the signed-in account.' },
    database: databaseAvailable
      ? { status: 'available', detail: 'At least one authenticated, account-scoped application-data query succeeded. This does not imply unrestricted SQL, schema, or migration administration.', actions: ['account_scoped_read'] }
      : { status: 'unavailable', detail: 'Database connectivity could not be verified because all account-scoped checks failed.' },
    profile: { status: 'available', detail: 'The signed-in profile was resolved.' },
    project_workspaces: projects === null ? { status: 'unavailable', detail: 'Project workspace storage could not be checked.' } : { status: 'available', detail: 'Account-owned project workspaces can be queried.', count: projects, actions: ['list', 'create', 'read'] },
    website_projects: websites === null ? { status: 'unavailable', detail: 'Website project storage could not be checked.' } : { status: 'available', detail: 'Account-owned website projects can be queried.', count: websites, actions: ['list', 'create', 'read'] },
    chat_history: chats === null ? { status: 'unavailable', detail: 'Chat history storage could not be checked.' } : { status: 'available', detail: 'Account-owned chat history can be queried.', count: chats, actions: ['read', 'persist'] },
    research_history: research === null ? { status: 'unavailable', detail: 'Research history storage is unavailable; check the research_reports migration.' } : { status: 'available', detail: 'Research reports and their source references are persisted for this account.', count: research, actions: ['search', 'read', 'save'] },
    github: { status: githubStatus, detail: githubStatus === 'available' ? 'A verified GitHub integration is connected. Repository reads and writes are exposed only in matching workflows; writes require a non-default branch, explicit user intent, confirm=true, and server-side authorization.' : githubStatus === 'not_connected' ? 'No verified GitHub integration is connected to this account.' : 'GitHub connection state could not be checked.', actions: githubStatus === 'available' ? ['read', 'write_with_explicit_approval', 'branch', 'commit', 'pull_request'] : ['connect', 'verify'] },
    vercel: { status: vercelStatus === 'unavailable' ? 'unavailable' : vercelStatus === 'available' || builderResults.some(([, value]) => value.status === 'ready') ? 'partial' : 'not_connected', detail: vercelStatus === 'available' ? 'The verified Vercel connection exposes deployment-status and bounded build-log reads, safe project-settings inspection, project creation, Git-based production deployment, preview-deployment deletion (completed preview targets only; production deployments are protected), allowlisted build-setting updates, production promotion, and rollback. Every write requires a separate approval of the exact proposed operation and confirm=true. Project-setting updates cannot change environment-variable values or access tokens; promotion and rollback validate the target project and READY production deployment.' : builderResults.some(([, value]) => value.status === 'ready') ? 'An account-scoped build/deploy provider is ready, but no verified Vercel management connection is available for direct deployment administration.' : vercelStatus === 'not_connected' ? 'No verified Vercel connection or ready account-scoped build provider was found.' : 'Vercel connection state could not be checked.', actions: vercelStatus === 'available' ? ['deployment_status', 'deployment_logs', 'read_project_settings', 'update_build_settings_with_approval', 'create_project_with_approval', 'deploy_git_repo_with_approval', 'delete_deployment_with_approval', 'promote_production_with_approval', 'rollback_production_with_approval'] : builderResults.some(([, value]) => value.status === 'ready') ? ['build', 'deploy_with_explicit_approval', 'connect_vercel_for_management'] : ['connect', 'verify'] },
    supabase_admin: { status: integrations === null ? 'unavailable' : verified.has('supabase') ? 'partial' : 'not_connected', detail: integrations === null ? 'Supabase integration state could not be checked.' : verified.has('supabase') ? 'A verified customer Supabase connection exposes metadata-only schema inspection (schemas, tables, columns, RLS flags, and policies), applied migration-history listing through the Management API, and named SQL migration execution using that customer’s access token. Migration execution requires a signed, expiring approval of the exact migration name and SQL, confirm=true, and a pending-before-execution audit record with explicit succeeded, failed, or uncertain outcomes. Schema inspection never reads table row contents and does not expose unrestricted arbitrary SQL.' : 'No verified Supabase integration is connected. The application database capability above covers account-scoped app queries, not Supabase project administration.', actions: verified.has('supabase') ? ['inspect_schema_metadata', 'list_applied_migrations', 'apply_migration_with_explicit_approval'] : ['connect', 'verify'] },
    mcp: { status: mcpStatus, detail: mcpStatus === 'available' ? 'One or more account-owned MCP servers are registered. Individual tools still require approval.' : mcpStatus === 'not_connected' ? 'No MCP servers are connected to this account.' : 'MCP connection state could not be checked.', count: mcp ?? undefined, actions: ['discover', 'approve', 'execute'] },
    builder_providers: { status: builderResults.some(([, value]) => value.status === 'ready') ? 'available' : 'partial', detail: 'Build-provider readiness is reported separately for each project type.' },
  };

  return NextResponse.json({
    checked_at: new Date().toISOString(),
    timezone: req.nextUrl.searchParams.get('timezone')?.slice(0, 80) || 'UTC',
    account: { user_id: auth.user.id, is_platform_owner: isPlatformOwner(auth.profile), plan: (await getEffectiveUserPlan(auth.user.id, isPlatformOwner(auth.profile))).key },
    capabilities,
    builders,
    summary: {
      available: Object.values(capabilities).filter(item => item.status === 'available').length,
      partial: Object.values(capabilities).filter(item => item.status === 'partial').length,
      unavailable: Object.values(capabilities).filter(item => item.status === 'unavailable').length,
      not_connected: Object.values(capabilities).filter(item => item.status === 'not_connected').length,
    },
  }, { headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Authorization, Cookie' } });
}
