import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getProfile, adminSupabase } from '@/lib/auth';
import { decryptMcpCredential } from '@/lib/mcp/outbound-security';
import { getBoundGitHubAppInstallationId } from '@/lib/integrations/customer-connections';
import { getGitHubAppInstallationTokenForId } from '@/lib/mcp/github-app-auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { assertWorkspaceAccess, downloadWorkspaceArchive, getWorkspaceManifest, safeSourcePath, WorkspaceSourceError } from '@/lib/workspace-source';
import { containsGithubSecret } from '@/lib/integrations/github-repository-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
type GithubAuth = { token: string; accountLogin: string; accountType: 'User' | 'Organization' };
function fail(error: unknown) {
  const status = error instanceof WorkspaceSourceError ? error.status : 502;
  return NextResponse.json({ error: error instanceof Error ? error.message : 'GitHub synchronization failed.' }, { status, headers: { 'Cache-Control': 'no-store' } });
}
async function github(token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', ...(init.headers || {}) },
    cache: 'no-store', signal: AbortSignal.timeout(20000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`GitHub returned ${response.status}: ${typeof payload.message === 'string' ? payload.message : 'API request failed.'}`);
  return payload as Record<string, any>;
}
async function getGithubAuth(userId: string): Promise<GithubAuth> {
  const { data, error } = await adminSupabase().from('user_integrations').select('credential_ciphertext,status,metadata')
    .eq('user_id', userId).eq('provider', 'github').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !data?.credential_ciphertext || data.status !== 'verified') throw new Error('Connect and verify the Braverton GitHub App in Integrations first.');
  const config = JSON.parse(decryptMcpCredential(data.credential_ciphertext)) as Record<string, unknown>;
  if (config.auth_method !== 'github_app') throw new Error('Reconnect GitHub using the Braverton GitHub App. Legacy OAuth connections cannot sync project files.');
  const installationId = getBoundGitHubAppInstallationId(config, data.metadata);
  const accountLogin = typeof config.account_login === 'string' ? config.account_login : '';
  const accountType = config.account_type === 'Organization' ? 'Organization' : 'User';
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(accountLogin)) throw new Error('The saved GitHub App account identity is incomplete. Reconnect GitHub.');
  return { token: await getGitHubAppInstallationTokenForId(installationId, { login: accountLogin, type: accountType }), accountLogin, accountType };
}
function repoName(value: unknown, fallback: string) {
  const name = (typeof value === 'string' ? value : fallback).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
  if (!name || name === '.' || name === '..') throw new Error('Enter a valid repository name.');
  return name;
}
export async function GET(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  try {
    const { id } = await params;
    const workspace = await assertWorkspaceAccess(auth.user.id, id);
    const { data, error } = await adminSupabase().from('project_github_connections')
      .select('repository_full_name,repository_url,default_branch,sync_branch,last_commit_sha,last_synced_revision,last_synced_at')
       .eq('project_id', workspace.id).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ connection: data || null }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return fail(error); }
}
export async function POST(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const limited = await enforceUserRateLimit(auth.user.id, 'workspace-github-sync', 3, 60 * 60);
  if (limited) return limited;
  try {
    const { id } = await params;
    const project = await assertWorkspaceAccess(auth.user.id, id, true);
    const workspaceId = project.id;
    const body = await req.json().catch(() => ({}));
    if (body.confirm !== true) throw new WorkspaceSourceError('Confirm the GitHub sync after reviewing the repository and proposed branch.', 400);
    const manifest = await getWorkspaceManifest(auth.user.id, workspaceId);
    if (!manifest.files.length) return NextResponse.json({ error: 'Add or import project source files before syncing to GitHub.' }, { status: 409 });
    const githubAuth = await getGithubAuth(auth.user.id);
    const db = adminSupabase();
    const { data: existing, error: existingError } = await db.from('project_github_connections').select('*').eq('project_id', workspaceId).maybeSingle();
    if (existingError) throw existingError;
    let fullName = typeof body.repository_full_name === 'string' ? body.repository_full_name.trim() : existing?.repository_full_name || '';
    let branch = typeof body.branch === 'string' ? body.branch.trim() : '';
    if (!/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(fullName)) {
      const name = repoName(body.repository_name, `${(project.project_name || 'braverton-project').toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-braverton`);
      const endpoint = githubAuth.accountType === 'Organization' ? `/orgs/${encodeURIComponent(githubAuth.accountLogin)}/repos` : '/user/repos';
      const created = await github(githubAuth.token, endpoint, { method: 'POST', body: JSON.stringify({ name, private: body.private !== false, auto_init: true, description: 'Project source synced from Braverton' }) });
      fullName = String(created.full_name || '');
      branch = '';
    }
    const [owner, repositoryName] = fullName.split('/');
    if (!owner || !repositoryName || (branch && branch.length > 250) || /[\r\n]/.test(branch)) throw new Error('The selected GitHub repository or branch is invalid.');
    const repository = await github(githubAuth.token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repositoryName)}`);
    if (String(repository.owner?.login || '').toLowerCase() !== githubAuth.accountLogin.toLowerCase()) throw new Error('Choose a repository owned by the connected GitHub App account.');
    const defaultBranch = String(repository.default_branch || '');
    if (!defaultBranch) throw new Error('GitHub did not return the repository default branch.');
    const archive = await downloadWorkspaceArchive(auth.user.id, workspaceId);
    const zip = await JSZip.loadAsync(archive, { checkCRC32: true, createFolders: false });
    const entries = Object.values(zip.files).filter((entry: any) => !entry.dir) as any[];
    if (entries.length > 150) throw new WorkspaceSourceError('GitHub sync is limited to 150 files per commit. Use the full ZIP export for larger projects.', 413);
    const baseRef = await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/ref/heads/${defaultBranch.split('/').map(encodeURIComponent).join('/')}`);
    const parentSha = String(baseRef.object?.sha || '');
    if (!/^[0-9a-f]{40}$/i.test(parentSha)) throw new Error('GitHub default branch head could not be resolved.');
    branch = branch || `braverton-sync/${workspaceId.slice(0, 8)}-${Date.now()}`;
    if (!branch || branch.length > 200 || branch === defaultBranch || branch.split('/').some((part: string) => !/^[A-Za-z0-9_.-]+$/.test(part) || part === '.' || part === '..')) {
      throw new WorkspaceSourceError('Choose a valid non-default GitHub feature branch.', 400);
    }
    await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/refs`, {
      method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: parentSha }),
    });
    const parent = await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/commits/${parentSha}`);
    const tree: Array<Record<string, string>> = [];
    let totalBytes = 0;
    for (const entry of entries) {
      const path = safeSourcePath(entry.name.replace(/^\/+/, ''));
      const bytes = await entry.async('nodebuffer');
      if (bytes.length > 5 * 1024 * 1024) throw new WorkspaceSourceError(`${path} exceeds GitHub's 5 MB per-file sync limit.`, 413);
      totalBytes += bytes.length;
      if (totalBytes > 20 * 1024 * 1024) throw new WorkspaceSourceError('GitHub sync is limited to 20 MB per commit. Use the ZIP export for larger projects.', 413);
      const binary = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|mp4|mp3|zip|wasm|bin)$/i.test(path);
      if (!binary && containsGithubSecret(bytes.toString('utf8'))) throw new WorkspaceSourceError(`${path} appears to contain a credential or secret. Remove it before syncing.`, 422);
      const blob = await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/blobs`, {
        method: 'POST', body: JSON.stringify(binary ? { content: bytes.toString('base64'), encoding: 'base64' } : { content: bytes.toString('utf8'), encoding: 'utf-8' }),
      });
      tree.push({ path, mode: '100644', type: 'blob', sha: String(blob.sha) });
    }
    if (!tree.length) throw new Error('No exportable source files were found.');
    const nextTree = await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: parent.tree.sha, tree }) });
    const commit = await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/commits`, { method: 'POST', body: JSON.stringify({ message: 'Sync project from Braverton', tree: nextTree.sha, parents: [parentSha] }) });
    await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/refs/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) });
    const verifiedRef = await github(githubAuth.token, `/repos/${owner}/${repositoryName}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
    if (String(verifiedRef.object?.sha || '') !== String(commit.sha)) throw new Error('GitHub accepted the commit but branch read-back verification did not match.');
    const { error: saveError } = await db.from('project_github_connections').upsert({
      project_id: workspaceId, user_id: project.user_id, repository_full_name: fullName,
      repository_url: String(repository.html_url || `https://github.com/${fullName}`), default_branch: defaultBranch, sync_branch: branch,
      last_commit_sha: String(commit.sha), last_synced_revision: manifest.revision, last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'project_id' });
    if (saveError) throw saveError;
    return NextResponse.json({ synced: true, repository: fullName, url: String(repository.html_url || `https://github.com/${fullName}`), defaultBranch, branch, commit: String(commit.sha), revision: manifest.revision, verified: true });
  } catch (error) { return fail(error); }
}
