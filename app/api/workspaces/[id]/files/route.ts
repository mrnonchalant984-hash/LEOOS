import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';
import { validateIdeFiles } from '@/lib/ide-files';
import { getWorkspaceManifest, readWorkspaceTextFile, replaceWorkspaceTextFiles, WorkspaceSourceError } from '@/lib/workspace-source';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteContext) {
  const context = await getProfile(req);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const access = await getProjectAccess(context.user.id, context.profile, id, 'read');
  if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  const workspaceId = access.id;
  const { data, error } = await adminSupabase().from('projects')
    .select('id,project_name,type,status,files,organization_id,user_id')
    .eq('id', workspaceId).maybeSingle();
  if (error) return NextResponse.json({ error: 'Workspace could not be loaded.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  try {
    const manifest = await getWorkspaceManifest(context.user.id, workspaceId);
    const legacyFiles = data.files && typeof data.files === 'object' && !Array.isArray(data.files) ? data.files as Record<string, string> : {};
    const files: Record<string, string> = manifest.revision === 0 ? { ...legacyFiles } : {};
    for (const entry of manifest.files.filter(item => item.kind === 'text')) {
      const saved = await readWorkspaceTextFile(context.user.id, workspaceId, entry.path);
      files[entry.path] = saved.content;
    }
    return NextResponse.json({ data: { ...data, files, source_revision: manifest.revision, access_role: access.role } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    const status = cause instanceof WorkspaceSourceError ? cause.status : 503;
    return NextResponse.json({ error: cause instanceof Error ? cause.message : 'Workspace source could not be loaded.' }, { status });
  }
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const context = await getProfile(req);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const contentLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > 2_100_000) return NextResponse.json({ error: 'Workspace update exceeds the request size limit.' }, { status: 413 });
  const { id } = await params;
  const access = await getProjectAccess(context.user.id, context.profile, id, 'write');
  if (!access) return NextResponse.json({ error: 'Workspace edit access required. Viewer roles are read-only.' }, { status: 403 });
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || !('files' in body) || !validateIdeFiles(body.files)) {
    return NextResponse.json({ error: 'Files must be a valid, bounded path-to-text map.' }, { status: 400 });
  }
  try {
    const workspaceId = access.id;
    const manifest = await getWorkspaceManifest(context.user.id, workspaceId);
    const expectedRevision = body.expected_revision ?? body.revision ?? manifest.revision;
    if (Number(expectedRevision) !== manifest.revision) {
      return NextResponse.json({ error: 'The workspace changed since this editor version was loaded. Reload before saving.' }, { status: 409 });
    }
    const data = await replaceWorkspaceTextFiles(context.user.id, workspaceId, body.files as Record<string, string>, expectedRevision);
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    const status = cause instanceof WorkspaceSourceError ? cause.status : 503;
    return NextResponse.json({ error: cause instanceof Error ? cause.message : 'Workspace files could not be saved.' }, { status });
  }
}
