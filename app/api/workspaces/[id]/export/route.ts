import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { adminSupabase, getProfile } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';
import { downloadWorkspaceArchive, safeSourcePath, WorkspaceSourceError, WORKSPACE_SOURCE_MAX_TOTAL_BYTES } from '@/lib/workspace-source';
import {
  isSensitiveWorkspaceExportContent,
  isSensitiveWorkspaceExportPath,
  workspaceFileDownloadFilename,
  workspaceDownloadFilename,
  WorkspaceExportError,
} from '@/lib/workspace-export';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };
const MAX_EXPORT_FILES = 250;

export async function GET(req: NextRequest, { params }: RouteContext) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'read');
  if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  const workspaceId = access.id;
  const { data: project, error } = await adminSupabase().from('projects')
    .select('id,project_name')
    .eq('id', workspaceId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Workspace could not be loaded for export.' }, { status: 503 });
  if (!project) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });

  try {
    const selectors = req.nextUrl.searchParams.getAll('path');
    if (selectors.length > MAX_EXPORT_FILES) throw new WorkspaceExportError('Select no more than 250 files or folders per export.', 400);
    const normalizedSelectors = selectors.map(selector => safeSourcePath(selector));
    const archive = await downloadWorkspaceArchive(auth.user.id, workspaceId);
    const source = await JSZip.loadAsync(archive, { checkCRC32: true, createFolders: false });
    const files = new Map<string, Buffer>();
    let totalBytes = 0;
    let omittedSensitiveFiles = 0;
    for (const entry of Object.values(source.files) as any[]) {
      if (entry.dir) continue;
      let filePath: string;
      try { filePath = safeSourcePath(entry.name); }
      catch { omittedSensitiveFiles += 1; continue; }
      const bytes = await entry.async('nodebuffer');
      totalBytes += bytes.length;
      if (totalBytes > WORKSPACE_SOURCE_MAX_TOTAL_BYTES) throw new WorkspaceExportError('The project archive exceeds the bounded export size.', 413);
      const text = bytes.includes(0) ? '' : bytes.toString('utf8');
      if (isSensitiveWorkspaceExportPath(filePath) || (text && isSensitiveWorkspaceExportContent(text))) {
        omittedSensitiveFiles += 1;
        continue;
      }
      files.set(filePath, bytes);
    }

    const selected = new Map<string, Buffer>();
    if (!normalizedSelectors.length) {
      for (const [filePath, bytes] of files) selected.set(filePath, bytes);
    } else {
      for (const selector of normalizedSelectors) {
        if (files.has(selector)) {
          selected.set(selector, files.get(selector)!);
          continue;
        }
        const matches = [...files.entries()].filter(([filePath]) => filePath.startsWith(selector + '/'));
        if (!matches.length) throw new WorkspaceExportError('A selected file or folder was not found.', 404);
        for (const [filePath, bytes] of matches) selected.set(filePath, bytes);
      }
    }
    if (!selected.size) throw new WorkspaceExportError('No exportable files were found in this selection.', 422);
    if (selected.size > MAX_EXPORT_FILES) throw new WorkspaceExportError('This export contains more than 250 files. Select a smaller folder or export subset.', 413);

    const headers = new Headers({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-LeonardX-Omitted-Sensitive-Files': String(omittedSensitiveFiles),
      'X-LeonardX-Exported-Files': String(selected.size),
    });
    if (normalizedSelectors.length === 1 && selected.has(normalizedSelectors[0])) {
      const filePath = normalizedSelectors[0];
      headers.set('Content-Type', 'application/octet-stream');
      headers.set('Content-Disposition', `attachment; filename="${workspaceFileDownloadFilename(filePath)}"`);
      const fileBytes = selected.get(filePath)!;
      const fileBody = new ArrayBuffer(fileBytes.byteLength);
      new Uint8Array(fileBody).set(fileBytes);
      return new NextResponse(fileBody, { headers });
    }

    const zip = new JSZip();
    const folder = zip.folder(workspaceDownloadFilename(project.project_name || 'workspace', 'zip').replace(/\.zip$/i, ''));
    if (!folder) throw new WorkspaceExportError('The project archive could not be created.', 500);
    for (const [filePath, bytes] of selected) folder.file(filePath, bytes);
    const output = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const archiveBody = new ArrayBuffer(output.byteLength);
    new Uint8Array(archiveBody).set(output);
    return new NextResponse(archiveBody, {
      headers: new Headers({
        ...Object.fromEntries(headers.entries()),
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${workspaceDownloadFilename(project.project_name || 'workspace', 'zip')}"`,
      }),
    });
  } catch (cause) {
    const status = cause instanceof WorkspaceExportError ? cause.status : cause instanceof WorkspaceSourceError ? cause.status : 500;
    return NextResponse.json({ error: cause instanceof Error ? cause.message : 'Workspace export failed.' }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
