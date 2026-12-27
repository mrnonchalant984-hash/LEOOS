import JSZip from 'jszip';
import { randomUUID } from 'node:crypto';
import { adminSupabase, isPlatformOwner } from '@/lib/auth';
import { isSafeZipEntryPath, normalizeIdePath, validateIdeFiles } from '@/lib/ide-files';
import { requireWorkspaceAccess, WorkspaceAccessError } from '@/lib/workspace-access';
import { indexWorkspaceFiles } from '@/lib/bram/project-rag';
import { invalidateBramProjectCaches } from '@/lib/bram/cache';

export const WORKSPACE_SOURCE_BUCKET = 'leo-files';
export const WORKSPACE_SOURCE_MAX_ARCHIVE_BYTES = 25 * 1024 * 1024;
export const WORKSPACE_SOURCE_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
export const WORKSPACE_SOURCE_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const WORKSPACE_SOURCE_MAX_FILES = 1500;
const EXCLUDED = new Set(['.git', 'node_modules', '.next', 'dist', 'build', 'coverage', '.turbo', '.vercel']);
const SENSITIVE = /(^|\/)(\.env(?!\.example$|\.sample$)(?:\..*)?|\.npmrc|\.netrc|id_rsa|id_ed25519|credentials?(?:[._-].*)?|service[-_]?account(?:[._-].*)?|secrets?(?:[._-].*)?|.*\.(pem|key|p12|pfx|keystore))$/i;
const TEXT_EXT = /(^|\/)(\.env\.example|Dockerfile|Makefile|Procfile|\.gitignore|\.gitattributes|\.editorconfig)$|\.(txt|md|mdx|json|jsonc|jsonl|ya?ml|toml|ini|conf|config|js|jsx|ts|tsx|mjs|cjs|css|scss|sass|less|html?|svg|xml|sh|bash|zsh|py|ipynb|go|rs|java|kt|kts|swift|c|h|cc|cpp|hpp|cs|fs|php|rb|sql|graphql|gql|prisma|dockerfile|gitignore|gitattributes|editorconfig|lock)$/i;

export type SourceEntry = { path: string; size: number; kind: 'text' | 'binary'; updatedAt?: string };
export type SourceManifest = { projectId: string; revision: number; files: SourceEntry[]; totalBytes: number; updatedAt: string | null };

export class WorkspaceSourceError extends Error {
  constructor(message: string, public status = 400) { super(message); this.name = 'WorkspaceSourceError'; }
}

export function safeSourcePath(value: unknown): string {
  const path = normalizeIdePath(value);
  if (!path || SENSITIVE.test(path) || path.split('/').some(part => EXCLUDED.has(part))) throw new WorkspaceSourceError('This file path is not allowed in a project workspace.', 400);
  return path;
}

async function loadProject(userId: string, projectId: string, requireWrite = false) {
  try { return await requireWorkspaceAccess(userId, projectId, requireWrite); }
  catch (error) {
    if (error instanceof WorkspaceAccessError) throw new WorkspaceSourceError(error.message, error.status);
    throw new WorkspaceSourceError('Project access could not be verified.', 503);
  }
}

async function ensureRecord(userId: string, projectId: string) {
  const db = adminSupabase();
  const { data, error } = await db.from('project_workspace_sources').select('*').eq('project_id', projectId).maybeSingle();
  if (error) throw new WorkspaceSourceError('Workspace storage metadata is unavailable. Apply the project workspace migration.', 503);
  if (data) return data;
  const { data: created, error: insertError } = await db.from('project_workspace_sources').insert({ project_id: projectId, user_id: userId, revision: 0, storage_path: null, file_count: 0, total_bytes: 0 }).select('*').single();
  if (insertError) {
    const { data: raced, error: readError } = await db.from('project_workspace_sources').select('*').eq('project_id', projectId).maybeSingle();
    if (readError || !raced) throw new WorkspaceSourceError('Workspace metadata could not be initialized.', 503);
    return raced;
  }
  return created;
}

async function readArchive(storagePath: string | null): Promise<JSZip> {
  if (!storagePath) return new JSZip();
  const { data, error } = await adminSupabase().storage.from(WORKSPACE_SOURCE_BUCKET).download(storagePath);
  if (error || !data) throw new WorkspaceSourceError('The saved project archive could not be loaded.', 503);
  const bytes = Buffer.from(await data.arrayBuffer());
  if (bytes.length > WORKSPACE_SOURCE_MAX_ARCHIVE_BYTES) throw new WorkspaceSourceError('The saved project archive exceeds the supported size.', 413);
  try { return await JSZip.loadAsync(bytes, { checkCRC32: true, createFolders: false }); }
  catch { throw new WorkspaceSourceError('The saved project archive is invalid or corrupted.', 422); }
}

async function persistArchive(userId: string, projectId: string, current: any, zip: JSZip) {
  const files = Object.values(zip.files).filter((f: any) => !f.dir);
  if (files.length > WORKSPACE_SOURCE_MAX_FILES) throw new WorkspaceSourceError(`A workspace can contain at most ${WORKSPACE_SOURCE_MAX_FILES} files.`, 413);
  let total = 0;
  for (const file of files as any[]) {
    const path = safeSourcePath(file.name);
    const bytes = await file.async('nodebuffer');
    if (bytes.length > WORKSPACE_SOURCE_MAX_FILE_BYTES) throw new WorkspaceSourceError(`${path} exceeds the 5 MB per-file limit.`, 413);
    total += bytes.length;
    if (total > WORKSPACE_SOURCE_MAX_TOTAL_BYTES) throw new WorkspaceSourceError('The workspace exceeds the 50 MB uncompressed limit.', 413);
  }
  const archive = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 5 }, platform: 'UNIX' });
  if (archive.length > WORKSPACE_SOURCE_MAX_ARCHIVE_BYTES) throw new WorkspaceSourceError('The compressed workspace exceeds the 25 MB storage limit.', 413);
  const storageOwnerId = String(current.user_id || userId);
  const nextRevision = Number(current.revision || 0) + 1;
  const path = `project-workspaces/${storageOwnerId}/${projectId}/${nextRevision}-${randomUUID()}.zip`;
  const upload = await adminSupabase().storage.from(WORKSPACE_SOURCE_BUCKET).upload(path, archive, { contentType: 'application/zip', upsert: false, cacheControl: 'private, no-store' });
  if (upload.error) throw new WorkspaceSourceError('The project archive could not be saved to private storage.', 502);
  const db = adminSupabase();
  if (current.storage_path) {
    const { error: historyError } = await db.from('project_workspace_revisions').upsert({
      project_id: projectId,
      user_id: storageOwnerId,
      revision: Number(current.revision || 0),
      storage_path: current.storage_path,
      file_count: Number(current.file_count || 0),
      total_bytes: Number(current.total_bytes || 0),
      created_at: current.updated_at || new Date().toISOString(),
    }, { onConflict: 'project_id,revision', ignoreDuplicates: true });
    if (historyError) {
      await db.storage.from(WORKSPACE_SOURCE_BUCKET).remove([path]);
      throw new WorkspaceSourceError('Workspace version history could not be preserved. The edit was not saved.', 503);
    }
  }
  const { data, error } = await db.from('project_workspace_sources').update({ storage_path: path, revision: nextRevision, file_count: files.length, total_bytes: total, updated_at: new Date().toISOString() }).eq('project_id', projectId).eq('user_id', storageOwnerId).eq('revision', Number(current.revision || 0)).select('revision').maybeSingle();
  if (error || !data) {
    await db.storage.from(WORKSPACE_SOURCE_BUCKET).remove([path]);
    throw new WorkspaceSourceError('Another workspace change was saved first. Reload the workspace and retry your edit.', 409);
  }
  // Index source only after the archive revision is committed. Index failure never
  // rolls back a verified save or changes the save result into a false success.
  try {
    const indexFiles: Array<{ path: string; content: string }> = [];
    for (const file of files as any[]) {
      const sourcePath = safeSourcePath(file.name);
      if (!TEXT_EXT.test(sourcePath) || /(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb|\.map)$/i.test(sourcePath)) continue;
      const bytes = await file.async('nodebuffer');
      if (bytes.includes(0) || bytes.length > 500_000) continue;
      indexFiles.push({ path: sourcePath, content: bytes.toString('utf8') });
      if (indexFiles.length >= 500) break;
    }
    await invalidateBramProjectCaches(projectId);
    await indexWorkspaceFiles(storageOwnerId, projectId, nextRevision, indexFiles);
  } catch (indexError) {
    await db.from('project_workspace_sources').update({
      index_status: 'failed',
      index_error: (indexError instanceof Error ? indexError.message : 'index_failed').slice(0, 500),
    }).eq('project_id', projectId).eq('user_id', storageOwnerId).eq('revision', nextRevision);
    console.warn('Bram source indexing failed after verified save', { projectId, revision: nextRevision });
  }
  const { data: staleRevisions } = await db.from('project_workspace_revisions')
    .select('id,storage_path').eq('project_id', projectId).order('revision', { ascending: false }).range(30, 1000);
  if (staleRevisions?.length) {
    await db.from('project_workspace_revisions').delete().in('id', staleRevisions.map((row: any) => row.id));
    await db.storage.from(WORKSPACE_SOURCE_BUCKET).remove(staleRevisions.map((row: any) => row.storage_path));
  }
  return { revision: nextRevision, totalBytes: total, fileCount: files.length };
}

export async function assertWorkspaceAccess(userId: string, projectId: string, requireWrite = false) { return loadProject(userId, projectId, requireWrite); }

export async function getWorkspaceManifest(userId: string, projectId: string): Promise<SourceManifest> {
  const project = await loadProject(userId, projectId);
  const record = await ensureRecord(project.user_id, project.id);
  const zip = await readArchive(record.storage_path);
  const files: SourceEntry[] = [];
  for (const f of Object.values(zip.files) as any[]) {
    if (f.dir) continue;
    const path = safeSourcePath(f.name);
    const bytes = await f.async('nodebuffer');
    files.push({ path, size: bytes.length, kind: TEXT_EXT.test(path) || !/\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|mp4|mp3|zip|wasm|bin)$/i.test(path) ? 'text' : 'binary' });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { projectId: project.id, revision: Number(record.revision || 0), files, totalBytes: Number(record.total_bytes || 0), updatedAt: record.updated_at || null };
}

export async function mergeWorkspaceFiles(userId: string, projectId: string, incoming: Record<string, string>, expectedRevision?: unknown) {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new WorkspaceSourceError('Provide a path-to-text file map.', 400);
  const entries = Object.entries(incoming);
  if (!entries.length || entries.length > WORKSPACE_SOURCE_MAX_FILES) throw new WorkspaceSourceError('The file update is empty or exceeds the workspace file limit.', 413);
  const project = await loadProject(userId, projectId, true);
  const current = await ensureRecord(project.user_id, project.id);
  if (expectedRevision !== undefined && Number(expectedRevision) !== Number(current.revision || 0)) throw new WorkspaceSourceError('The workspace changed since the visual edit was prepared. Reload before saving.', 409);
  const zip = await readArchive(current.storage_path);
  const { data: legacyProject, error: legacyReadError } = await adminSupabase()
     .from('projects').select('files').eq('id', project.id).eq('user_id', project.user_id).maybeSingle();
  if (legacyReadError || !legacyProject) throw new WorkspaceSourceError('The project source index could not be loaded.', 503);
  const legacyFiles = legacyProject.files && typeof legacyProject.files === 'object' && !Array.isArray(legacyProject.files)
    ? legacyProject.files as Record<string, unknown> : {};
  for (const [rawPath, content] of Object.entries(legacyFiles)) {
    if (typeof content !== 'string') continue;
    const path = safeSourcePath(rawPath);
    if (!zip.file(path)) zip.file(path, content);
  }
  for (const [rawPath, content] of entries) {
    const path = safeSourcePath(rawPath);
    if (typeof content !== 'string') throw new WorkspaceSourceError(`File content for ${path} must be text.`, 400);
    zip.file(path, content);
  }
  const saved = await persistArchive(project.user_id, project.id, current, zip);
  for (const [rawPath, expectedContent] of entries) {
    const path = safeSourcePath(rawPath);
    const readBack = await readWorkspaceTextFile(userId, project.id, path);
    if (readBack.content !== expectedContent || readBack.revision !== saved.revision) {
      throw new WorkspaceSourceError(`Saved file verification failed for ${path}.`, 503);
    }
  }
  const mirror = { ...legacyFiles };
  for (const [rawPath, content] of entries) mirror[safeSourcePath(rawPath)] = content;
  let legacyMirrorSynced = false;
  if (Object.values(mirror).every(value => typeof value === 'string')) {
    const { validateIdeFiles } = await import('@/lib/ide-files');
    if (validateIdeFiles(mirror as Record<string, string>)) {
      const { data: updated, error: mirrorError } = await adminSupabase().from('projects')
         .update({ files: mirror }).eq('id', project.id).eq('user_id', project.user_id)
        .select('files').maybeSingle();
      if (!mirrorError && updated?.files && entries.every(([rawPath, content]) => (updated.files as Record<string, unknown>)[safeSourcePath(rawPath)] === content)) {
        legacyMirrorSynced = true;
      }
    }
  }
  return { project_id: project.id, revision: saved.revision, files_saved: entries.length,
    verified_files: entries.map(([path]) => safeSourcePath(path)), persisted: true,
    readback_verified: true, legacy_mirror_synced: legacyMirrorSynced };
}

export async function replaceWorkspaceTextFiles(
  userId: string,
  projectId: string,
  incoming: Record<string, string>,
  expectedRevision: unknown,
) {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    throw new WorkspaceSourceError('Provide a path-to-text file map.', 400);
  }
  const normalized: Record<string, string> = {};
  let totalBytes = 0;
  for (const [rawPath, content] of Object.entries(incoming)) {
    const path = safeSourcePath(rawPath);
    if (!TEXT_EXT.test(path)) throw new WorkspaceSourceError('Only supported text/code files can be saved through the editor.', 415);
    if (typeof content !== 'string') throw new WorkspaceSourceError(`File content for ${path} must be text.`, 400);
    const bytes = Buffer.from(content, 'utf8');
    if (bytes.length > WORKSPACE_SOURCE_MAX_FILE_BYTES || bytes.includes(0)) {
      throw new WorkspaceSourceError(`${path} exceeds the 5 MB text limit or contains binary data.`, 413);
    }
    totalBytes += bytes.length;
    if (totalBytes > WORKSPACE_SOURCE_MAX_TOTAL_BYTES) throw new WorkspaceSourceError('The editor update exceeds the 50 MB workspace limit.', 413);
    normalized[path] = content;
  }
  if (Object.keys(normalized).length > WORKSPACE_SOURCE_MAX_FILES || !validateIdeFiles(normalized)) {
    throw new WorkspaceSourceError('The editor update exceeds workspace file or path limits.', 413);
  }
  const project = await loadProject(userId, projectId, true);
  const current = await ensureRecord(project.user_id, project.id);
  if (Number(expectedRevision) !== Number(current.revision || 0)) {
    throw new WorkspaceSourceError('The workspace changed while the editor was open. Reload before saving.', 409);
  }
  const zip = await readArchive(current.storage_path);
  let removedTextFiles = 0;
  for (const entry of Object.values(zip.files) as any[]) {
    if (entry.dir) continue;
    const path = safeSourcePath(entry.name);
    if (TEXT_EXT.test(path)) {
      zip.remove(entry.name);
      removedTextFiles += 1;
    }
  }
  for (const [path, content] of Object.entries(normalized)) zip.file(path, content);
  const saved = await persistArchive(project.user_id, project.id, current, zip);
  for (const [path, expectedContent] of Object.entries(normalized)) {
    const readBack = await readWorkspaceTextFile(userId, project.id, path);
    if (readBack.content !== expectedContent || readBack.revision !== saved.revision) {
      throw new WorkspaceSourceError(`Saved file verification failed for ${path}.`, 503);
    }
  }
  const { data: mirror, error: mirrorError } = await adminSupabase().from('projects')
    .update({ files: normalized }).eq('id', project.id).eq('user_id', project.user_id).select('files').maybeSingle();
  let legacyMirrorSynced = false;
  if (!mirrorError && mirror?.files) {
    const mirrorFiles = mirror.files as Record<string, unknown>;
    legacyMirrorSynced = Object.entries(normalized).every(([path, content]) => mirrorFiles[path] === content);
  }
  return {
    project_id: project.id,
    revision: saved.revision,
    files_saved: Object.keys(normalized).length,
    text_files_replaced: removedTextFiles,
    persisted: true,
    readback_verified: true,
    legacy_mirror_synced: legacyMirrorSynced,
  };
}

export async function importWorkspaceZip(userId: string, projectId: string, bytes: Buffer, expectedRevision?: unknown) {
  if (bytes.length < 4 || bytes.length > WORKSPACE_SOURCE_MAX_ARCHIVE_BYTES) throw new WorkspaceSourceError('ZIP uploads must be between 4 bytes and 25 MB.', 413);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new WorkspaceSourceError('Upload a valid ZIP archive.', 415);
  const project = await loadProject(userId, projectId, true);
  const current = await ensureRecord(project.user_id, project.id);
  if (expectedRevision !== undefined && Number(expectedRevision) !== Number(current.revision || 0)) throw new WorkspaceSourceError('The workspace changed while the GitHub pull was being prepared. Nothing was overwritten; reload and retry.', 409);
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(bytes, { checkCRC32: true, createFolders: false }); }
  catch { throw new WorkspaceSourceError('The ZIP archive is invalid, encrypted, or corrupted.', 422); }
  const clean = new JSZip();
  for (const entry of Object.values(zip.files) as any[]) {
    if (entry.dir) continue;
    const entryPath = entry.name.replace(/\/$/, '');
    const originalName = typeof entry.unsafeOriginalName === 'string' ? entry.unsafeOriginalName.replace(/\/$/, '') : entryPath;
    if (!isSafeZipEntryPath(originalName, entryPath)) throw new WorkspaceSourceError('The ZIP contains an unsafe file path.', 422);
    const path = safeSourcePath(entryPath);
    if (entry.unixPermissions && ((Number(entry.unixPermissions) & 0o170000) === 0o120000)) throw new WorkspaceSourceError('Symbolic links are not permitted in uploaded projects.', 422);
    clean.file(path, await entry.async('nodebuffer'));
  }
  const result = await persistArchive(project.user_id, project.id, current, clean);
  return result;
}

export async function ensureWorkspaceSourceIndexed(userId: string, projectId: string) {
  const project = await loadProject(userId, projectId);
  const record = await ensureRecord(project.user_id, project.id);
  // Older deployments do not have the index metadata columns until the Bram migration is applied.
  if (record.indexed_revision === null || record.indexed_revision === undefined) return { available: false, indexed: false, chunks: 0 };
  const currentRevision = Number(record.revision || 0);
  if (Number(record.indexed_revision) === currentRevision && ['ready', 'partial', 'lexical', 'empty'].includes(String(record.index_status))) {
    return { available: true, indexed: false, chunks: 0 };
  }
  const zip = await readArchive(record.storage_path);
  const files: Array<{ path: string; content: string }> = [];
  for (const entry of Object.values(zip.files) as any[]) {
    if (entry.dir) continue;
    let path: string;
    try { path = safeSourcePath(entry.name); } catch { continue; }
    if (!TEXT_EXT.test(path) || /(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb|\.map)$/i.test(path)) continue;
    const bytes = await entry.async('nodebuffer');
    if (bytes.includes(0) || bytes.length > 500_000) continue;
    files.push({ path, content: bytes.toString('utf8') });
    if (files.length >= 500) break;
  }
  await invalidateBramProjectCaches(project.id);
  try {
    const result = await indexWorkspaceFiles(project.user_id, project.id, currentRevision, files);
    return { available: true, indexed: true, chunks: result.chunks, embedded: result.embedded, truncated: result.truncated };
  } catch (error) {
    await adminSupabase().from('project_workspace_sources').update({
      index_status: 'failed', index_error: (error instanceof Error ? error.message : 'index_failed').slice(0, 500),
    }).eq('project_id', project.id).eq('user_id', project.user_id);
    throw new WorkspaceSourceError('The existing project could not be indexed for Bram retrieval.', 503);
  }
}

export async function readWorkspaceTextFile(userId: string, projectId: string, rawPath: unknown) {
  const path = safeSourcePath(rawPath);
  const project = await loadProject(userId, projectId);
  const record = await ensureRecord(project.user_id, project.id);
  const zip = await readArchive(record.storage_path);
  const entry = zip.file(path);
  if (!entry) throw new WorkspaceSourceError('File not found.', 404);
  if (!TEXT_EXT.test(path)) throw new WorkspaceSourceError('This file is not classified as editable text.', 415);
  const bytes = await entry.async('nodebuffer');
  if (bytes.length > WORKSPACE_SOURCE_MAX_FILE_BYTES || bytes.includes(0)) throw new WorkspaceSourceError('This file cannot be opened as text.', 415);
  return { path, content: bytes.toString('utf8'), revision: Number(record.revision || 0) };
}

export async function writeWorkspaceTextFile(userId: string, projectId: string, rawPath: unknown, content: unknown, expectedRevision: unknown) {
  const path = safeSourcePath(rawPath);
  if (!TEXT_EXT.test(path)) throw new WorkspaceSourceError('Only supported text/code files can be edited.', 415);
  if (typeof content !== 'string') throw new WorkspaceSourceError('File content must be text.', 400);
  const bytes = Buffer.from(content, 'utf8');
  if (bytes.length > WORKSPACE_SOURCE_MAX_FILE_BYTES || bytes.includes(0)) throw new WorkspaceSourceError('File content exceeds the 5 MB text limit or contains binary data.', 413);
  const project = await loadProject(userId, projectId, true);
  const current = await ensureRecord(project.user_id, project.id);
  if (Number(expectedRevision) !== Number(current.revision || 0)) throw new WorkspaceSourceError('The workspace changed since it was opened. Reload before saving.', 409);
  const zip = await readArchive(current.storage_path);
  zip.file(path, bytes);
  const result = await persistArchive(project.user_id, project.id, current, zip);
  return { path, ...result };
}

export async function deleteWorkspaceFile(userId: string, projectId: string, rawPath: unknown, expectedRevision: unknown) {
  const path = safeSourcePath(rawPath);
  const project = await loadProject(userId, projectId, true);
  const current = await ensureRecord(project.user_id, project.id);
  if (Number(expectedRevision) !== Number(current.revision || 0)) throw new WorkspaceSourceError('The workspace changed since it was opened. Reload before deleting.', 409);
  const zip = await readArchive(current.storage_path);
  if (!zip.file(path)) throw new WorkspaceSourceError('File not found.', 404);
  zip.remove(path);
  return { path, ...(await persistArchive(project.user_id, project.id, current, zip)) };
}


export async function downloadWorkspaceArchive(userId: string, projectId: string) {
  const project = await loadProject(userId, projectId);
  const record = await ensureRecord(project.user_id, project.id);
  if (!record.storage_path) throw new WorkspaceSourceError('This workspace does not contain uploaded source files yet.', 404);
  const { data, error } = await adminSupabase().storage.from(WORKSPACE_SOURCE_BUCKET).download(record.storage_path);
  if (error || !data) throw new WorkspaceSourceError('The saved project archive could not be downloaded.', 503);
  const bytes = Buffer.from(await data.arrayBuffer());
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true, createFolders: false });
  if (!zip.file('README.md')) zip.file('README.md', `# Project workspace\n\nExported from Braverton.\n\n## Setup\n\n1. Review package.json and install dependencies.\n2. Copy .env.example to .env.local and fill in your own credentials.\n3. Run the development command documented by the project.\n\nSecrets and .env files are intentionally excluded from exports.\n`);
  if (!zip.file('.env.example')) zip.file('.env.example', '# Add required environment variable names here. Do not commit secrets.\n');
  return Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 5 } }));
}

export async function listWorkspaceRevisions(userId: string, projectId: string) {
  const project = await loadProject(userId, projectId);
  const { data, error } = await adminSupabase().from('project_workspace_revisions')
    .select('revision,file_count,total_bytes,created_at')
     .eq('project_id', project.id).eq('user_id', project.user_id)
    .order('revision', { ascending: false }).limit(30);
  if (error) throw new WorkspaceSourceError('Workspace version history is unavailable. Apply the workspace revisions migration.', 503);
  const current = await ensureRecord(project.user_id, project.id);
  return {
    currentRevision: Number(current.revision || 0),
    revisions: [
      ...(current.storage_path ? [{ revision: Number(current.revision || 0), file_count: Number(current.file_count || 0), total_bytes: Number(current.total_bytes || 0), created_at: current.updated_at || null, current: true }] : []),
      ...((data || []).map(row => ({ ...row, current: false }))),
    ].slice(0, 30),
  };
}

export async function restoreWorkspaceRevision(userId: string, projectId: string, targetRevision: unknown, expectedRevision: unknown) {
  const revision = Number(targetRevision);
  if (!Number.isSafeInteger(revision) || revision < 1) throw new WorkspaceSourceError('Choose a valid saved revision.', 400);
  const project = await loadProject(userId, projectId, true);
  const current = await ensureRecord(project.user_id, project.id);
  if (Number(expectedRevision) !== Number(current.revision || 0)) throw new WorkspaceSourceError('The workspace changed since history was loaded. Refresh before restoring.', 409);
  const { data: snapshot, error } = await adminSupabase().from('project_workspace_revisions')
    .select('storage_path') .eq('project_id', project.id).eq('user_id', project.user_id).eq('revision', revision).maybeSingle();
  if (error) throw new WorkspaceSourceError('The selected revision could not be loaded.', 503);
  if (!snapshot?.storage_path) throw new WorkspaceSourceError('That revision is no longer available.', 404);
  const { data: blob, error: downloadError } = await adminSupabase().storage.from(WORKSPACE_SOURCE_BUCKET).download(snapshot.storage_path);
  if (downloadError || !blob) throw new WorkspaceSourceError('The selected revision archive could not be restored.', 503);
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(Buffer.from(await blob.arrayBuffer()), { checkCRC32: true, createFolders: false }); }
  catch { throw new WorkspaceSourceError('The selected revision archive is corrupted.', 422); }
  return { restoredFrom: revision, ...(await persistArchive(project.user_id, project.id, current, zip)) };
}



const PREVIEW_SOURCE_EXTENSIONS = new Set(['.css','.scss','.sass','.html','.js','.jsx','.ts','.tsx','.mjs','.cjs','.json','.md','.mdx','.svg','.txt','.xml','.webmanifest','.yaml','.yml','.toml']);

export async function getWorkspacePreviewFiles(userId: string, projectId: string): Promise<Record<string, string> | null> {
  const project = await loadProject(userId, projectId);
  const record = await ensureRecord(project.user_id, project.id);
  if (!record.storage_path) return null;
  const zip = await readArchive(record.storage_path);
  const files: Record<string, string> = {};
  for (const entry of Object.values(zip.files) as any[]) {
    if (entry.dir) continue;
    const path = safeSourcePath(entry.name);
    const fileName = path.slice(path.lastIndexOf('/') + 1);
    const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
    if (!PREVIEW_SOURCE_EXTENSIONS.has(extension)) continue;
    const bytes = await entry.async('nodebuffer');
    if (bytes.includes(0)) continue;
    files[path] = bytes.toString('utf8');
  }
  return Object.keys(files).length ? files : null;
}
