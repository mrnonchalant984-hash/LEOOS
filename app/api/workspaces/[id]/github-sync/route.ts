import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getProfile, adminSupabase } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';
import { getBoundGitHubAppInstallationId, openConnectionConfig } from '@/lib/integrations/customer-connections';
import { getGitHubAppInstallationTokenForId } from '@/lib/mcp/github-app-auth';
import { containsGithubSecret, isSafeGithubPath, isSafeGithubRef, isSensitiveGithubPath } from '@/lib/integrations/github-repository-security';
import { getWorkspaceManifest, downloadWorkspaceArchive, importWorkspaceZip, safeSourcePath, WORKSPACE_SOURCE_MAX_ARCHIVE_BYTES, WorkspaceSourceError } from '@/lib/workspace-source';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
type Json = Record<string, any>;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}
function repoName(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value.trim())) throw new Error('Use a GitHub owner/repository name.');
  return value.trim();
}
function branchName(value: unknown) {
  if (typeof value !== 'string' || !isSafeGithubRef(value.trim()) || /^(main|master)$/i.test(value.trim())) throw new Error('Choose a valid non-default feature branch. Braverton will not push directly to main or master.');
  return value.trim();
}
async function connectionToken(userId: string) {
  const { data, error } = await adminSupabase().from('user_integrations')
    .select('id,credential_ciphertext,status,metadata').eq('user_id', userId).eq('provider', 'github')
    .eq('status', 'verified').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !data) throw new Error('Connect and verify GitHub in Integrations before syncing.');
  const config = openConnectionConfig(data.credential_ciphertext);
  if (config.auth_method === 'github_app') {
    const installationId = getBoundGitHubAppInstallationId(config, data.metadata);
    const accountLogin = config.account_login;
    const accountType = config.account_type === 'Organization' ? 'Organization' : 'User';
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(accountLogin)) throw new Error('The saved GitHub App account identity is incomplete. Reconnect GitHub.');
    return await getGitHubAppInstallationTokenForId(installationId, { login: accountLogin, type: accountType });
  }
  if (!config.token) throw new Error('The GitHub connection does not contain a usable credential. Reconnect GitHub.');
  return config.token;
}
async function gh(token: string, url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Braverton-Workspace-Sync',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers || {}),
    },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const status = response.status === 404 ? 404 : response.status === 403 || response.status === 429 ? 429 : 502;
    throw Object.assign(new Error(status === 404 ? 'The repository, branch, or file was not found.' : status === 429 ? 'GitHub denied access or rate-limited this request.' : 'GitHub repository sync failed.'), { status });
  }
  return body as Json;
}

export async function GET(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return fail('Authentication required.', 401);
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'read');
  if (!access) return fail('Workspace not found.', 404);
  const workspaceId = access.id;
  const { data, error } = await adminSupabase().from('project_github_connections')
    .select('repository_full_name,repository_url,default_branch,sync_branch,last_commit_sha,last_synced_revision,last_synced_at,updated_at')
    .eq('project_id', workspaceId).eq('user_id', access.user_id).maybeSingle();
  if (error) return fail('GitHub sync metadata is unavailable. Apply the team workspace migration.', 503);
  return NextResponse.json({ connection: data || null }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return fail('Authentication required.', 401);
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'write');
  if (!access) return fail('Workspace edit access required. Viewer roles cannot sync repositories.', 403);
  const workspaceId = access.id;
  const body = await req.json().catch(() => null) as Json | null;
  if (!body || !['connect','push','pull'].includes(body.action)) return fail('Choose connect, push, or pull.');
  if (body.confirm !== true) return fail('Confirm the exact GitHub repository operation before continuing.', 403);
  try {
    const token = await connectionToken(auth.user.id);
    const db = adminSupabase();
    const existing = await db.from('project_github_connections').select('*')
      .eq('project_id', workspaceId).eq('user_id', access.user_id).maybeSingle();

    if (body.action === 'connect') {
      const repo = repoName(body.repository);
      const info = await gh(token, `https://api.github.com/repos/${repo}`);
      if (info.archived === true || (info.permissions as Json | undefined)?.push !== true) throw new Error('Your connected GitHub account must have push permission to this non-archived repository.');
      const defaultBranch = String(info.default_branch || '');
      if (!isSafeGithubRef(defaultBranch)) throw new Error('GitHub did not return a valid default branch.');
      const branch = body.branch ? branchName(body.branch) : `braverton/project-${workspaceId.slice(0,8)}`;
      if (branch.toLowerCase() === defaultBranch.toLowerCase()) throw new Error('The sync branch must be different from the repository default branch.');
      let branchHead: string | null = null;
      try {
        const refResponse = await gh(token, `https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
        branchHead = String(refResponse.object?.sha || '');
      } catch (error) {
        if (Number((error as any)?.status) !== 404) throw error;
        const source = await gh(token, `https://api.github.com/repos/${repo}/git/ref/heads/${defaultBranch.split('/').map(encodeURIComponent).join('/')}`);
        branchHead = String(source.object?.sha || '');
        await gh(token, `https://api.github.com/repos/${repo}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: branchHead }) });
      }
      if (!branchHead || !/^[0-9a-f]{40}$/i.test(branchHead)) throw new Error('GitHub did not return a valid feature branch head.');
      const payload = {
        project_id: workspaceId, user_id: access.user_id, repository_full_name: repo,
        repository_url: `https://github.com/${repo}`, default_branch: defaultBranch, sync_branch: branch,
        last_commit_sha: branchHead, last_synced_revision: 0, last_synced_at: null,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await db.from('project_github_connections').upsert(payload, { onConflict: 'project_id' }).select('repository_full_name,repository_url,default_branch').single();
      if (error) throw new Error('The GitHub repository connection could not be saved. Apply the team workspace migration.');
      return NextResponse.json({ connected: true, connection: data, message: 'Repository linked to a protected Braverton feature branch.' }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (existing.error || !existing.data) return fail('Link a GitHub repository to this workspace first.', 409);
    const repo = repoName(existing.data.repository_full_name);
    if (!existing.data.sync_branch) return fail('This repository has no protected Braverton sync branch. Reconnect it before syncing.', 409);
    const branch = branchName(existing.data.sync_branch);

    if (body.action === 'pull') {
      const localManifest = await getWorkspaceManifest(access.user_id, workspaceId);
      const lastSyncedRevision = Number(existing.data.last_synced_revision || 0);
      if (localManifest.revision !== lastSyncedRevision) {
        throw Object.assign(new Error('Your local workspace has edits that have not been pushed to GitHub. Push or export those changes before pulling; Braverton will not overwrite them.'), { status: 409 });
      }
      const startingHead = await gh(token, `https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
      const startingSha = String(startingHead.object?.sha || '');
      if (!/^[0-9a-f]{40}$/i.test(startingSha)) throw new Error('GitHub branch head could not be resolved before pull.');
      const archiveResponse = await fetch(`https://api.github.com/repos/${repo}/zipball/${encodeURIComponent(branch)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Braverton-Workspace-Sync' },
        cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30000),
      });
      if (![301,302].includes(archiveResponse.status)) throw new Error('GitHub did not provide a repository archive for this branch.');
      const location = archiveResponse.headers.get('location');
      if (!location) throw new Error('GitHub returned an invalid archive redirect.');
      const target = new URL(location);
      if (target.protocol !== 'https:' || target.hostname !== 'codeload.github.com') throw new Error('GitHub returned an untrusted archive host.');
      const download = await fetch(target, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(60000) });
      if (!download.ok) throw new Error('The GitHub archive could not be downloaded.');
      const bytes = Buffer.from(await download.arrayBuffer());
      if (bytes.length < 4 || bytes.length > WORKSPACE_SOURCE_MAX_ARCHIVE_BYTES) throw new Error('The GitHub archive exceeds the 25 MB workspace import limit.');
      const source = await JSZip.loadAsync(bytes, { checkCRC32: true, createFolders: false });
      const entries = Object.values(source.files).filter((f: any) => !f.dir) as any[];
      const roots = entries.map((f: any) => f.name.split('/')[0]).filter(Boolean);
      const wrapper = roots.length && roots.every((x: string) => x === roots[0]) ? roots[0] : '';
      const clean = new JSZip();
      for (const entry of entries) {
        const path = wrapper ? entry.name.slice(wrapper.length).replace(/^\//, '') : entry.name;
        if (!path || !isSafeGithubPath(path) || isSensitiveGithubPath(path)) continue;
        if (entry.unsafeOriginalName || (entry.unixPermissions && ((Number(entry.unixPermissions) & 0o170000) === 0o120000))) throw new Error('The repository archive contains an unsafe path or symbolic link.');
        const content = await entry.async('nodebuffer');
        clean.file(path, content);
      }
      const zip = await clean.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 5 } });
      const finalHead = await gh(token, `https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
      const finalSha = String(finalHead.object?.sha || '');
      if (finalSha !== startingSha) throw Object.assign(new Error('The GitHub branch changed while its archive was downloading. Nothing was imported; retry the pull.'), { status: 409 });
      const imported = await importWorkspaceZip(access.user_id, workspaceId, zip, localManifest.revision);
      const { error: syncError } = await db.from('project_github_connections').update({
        last_commit_sha: finalSha, last_synced_revision: imported.revision,
        last_synced_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq('project_id', workspaceId).eq('user_id', access.user_id);
      if (syncError) throw new WorkspaceSourceError('The source was imported, but GitHub sync metadata could not be saved. Refresh the connection status before another sync.', 503);
      return NextResponse.json({ pulled: true, imported, repository: repo, branch, commit_sha: finalSha }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const manifest = await getWorkspaceManifest(access.user_id, workspaceId);
    const head = await gh(token, `https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
    const parentSha = String(head.object?.sha || '');
    if (!/^[0-9a-f]{40}$/i.test(parentSha)) throw new Error('GitHub branch head could not be resolved.');
    if (existing.data.last_commit_sha && String(existing.data.last_commit_sha) !== parentSha) {
      throw Object.assign(new Error('The GitHub branch has advanced since the last sync. Pull the remote changes or review the branch before pushing again.'), { status: 409 });
    }
    const parent = await gh(token, `https://api.github.com/repos/${repo}/git/commits/${parentSha}`);
    const baseTree = String(parent.tree?.sha || '');
    const remote = await gh(token, `https://api.github.com/repos/${repo}/git/trees/${baseTree}?recursive=1`);
    if (remote.truncated) throw new Error('The remote repository is too large for a safe one-pass sync. Use a smaller feature branch.');
    const remoteFiles = new Map<string,string>((remote.tree || []).filter((x: Json) => x.type === 'blob').map((x: Json) => [String(x.path), String(x.sha)]));
    const archive = await downloadWorkspaceArchive(access.user_id, workspaceId);
    const zip = await JSZip.loadAsync(archive, { checkCRC32: true, createFolders: false });
    const entries: Json[] = [];
    const changed: string[] = [];
    let totalBytes = 0;
    for (const entry of Object.values(zip.files) as any[]) {
      if (entry.dir) continue;
      const filePath = safeSourcePath(entry.name);
      const bytes = await entry.async('nodebuffer');
      totalBytes += bytes.length;
      if (bytes.length > 5 * 1024 * 1024 || totalBytes > 20 * 1024 * 1024) throw new Error('Project files exceed the GitHub sync size limits.');
      const binary = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|mp4|mp3|zip|wasm|bin)$/i.test(filePath);
      const textContent = binary ? '' : bytes.toString('utf8');
      if (!binary && (bytes.includes(0) || containsGithubSecret(textContent))) throw new Error(`The file ${filePath} appears to contain binary data or a secret and was excluded from sync.`);
      const blob = await gh(token, `https://api.github.com/repos/${repo}/git/blobs`, {
        method: 'POST',
        body: JSON.stringify(binary ? { content: bytes.toString('base64'), encoding: 'base64' } : { content: textContent, encoding: 'utf-8' }),
      });
      if (!/^[0-9a-f]{40}$/i.test(String(blob.sha || ''))) throw new Error('GitHub did not confirm a project file blob.');
      if (remoteFiles.get(filePath) === blob.sha) continue;
      entries.push({ path: filePath, mode: '100644', type: 'blob', sha: blob.sha });
      changed.push(filePath);
    }
    if (!changed.length) return NextResponse.json({ pushed: true, unchanged: true, branch, commit_sha: parentSha, message: 'The selected branch already matches the workspace text files.' });
    const tree = await gh(token, `https://api.github.com/repos/${repo}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: baseTree, tree: entries }) });
    const commit = await gh(token, `https://api.github.com/repos/${repo}/git/commits`, { method: 'POST', body: JSON.stringify({ message: typeof body.message === 'string' ? body.message.slice(0,180) : 'Sync Braverton workspace', tree: tree.sha, parents: [parentSha] }) });
    const latest = await gh(token, `https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
    if (String(latest.object?.sha || '') !== parentSha) throw new Error('The remote branch changed during sync. No ref update was attempted; pull or retry after reviewing the changes.');
    await gh(token, `https://api.github.com/repos/${repo}/git/refs/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) });
    const verify = await gh(token, `https://api.github.com/repos/${repo}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
    if (String(verify.object?.sha || '') !== String(commit.sha)) throw new Error('GitHub accepted the push but read-back verification did not match.');
    await db.from('project_github_connections').update({
      last_commit_sha: String(commit.sha), last_synced_revision: manifest.revision,
      last_synced_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq('project_id', workspaceId).eq('user_id', access.user_id);
    return NextResponse.json({ pushed: true, verified: true, branch, parent_sha: parentSha, commit_sha: commit.sha, changed_files: changed, commit_url: `https://github.com/${repo}/commit/${commit.sha}` }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = Number((error as any)?.status) || (error instanceof WorkspaceSourceError ? error.status : 400);
    return fail(error instanceof Error ? error.message : 'GitHub sync failed.', status);
  }
}
