import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';
import { adminSupabase } from '@/lib/auth';
import { restoreWorkspaceSourceVersion, WorkspaceSourceError } from '@/lib/workspace-source';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'read');
  if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  const { data, error } = await adminSupabase().from('project_workspace_source_versions')
    .select('id,revision,file_count,total_bytes,created_at')
    .eq('project_id', id).order('revision', { ascending: false }).limit(30);
  if (error) return NextResponse.json({ error: 'Version history is unavailable. Apply the workspace revision migration.' }, { status: 503 });
  return NextResponse.json({ versions: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'write');
  if (!access) return NextResponse.json({ error: 'Workspace edit access required.' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const revision = Number(body?.revision);
  if (!Number.isSafeInteger(revision) || revision < 0) return NextResponse.json({ error: 'Choose a valid saved revision.' }, { status: 400 });
  try {
    const data = await restoreWorkspaceSourceVersion(auth.user.id, id, revision);
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const status = error instanceof WorkspaceSourceError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Workspace restore failed.' }, { status });
  }
}
