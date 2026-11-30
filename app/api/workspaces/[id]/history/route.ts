import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';
import { listWorkspaceRevisions, restoreWorkspaceRevision, WorkspaceSourceError } from '@/lib/workspace-source';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
function fail(error: unknown) {
  const status = error instanceof WorkspaceSourceError ? error.status : 500;
  return NextResponse.json({ error: error instanceof Error ? error.message : 'Workspace history operation failed.' }, { status, headers: { 'Cache-Control': 'no-store' } });
}
export async function GET(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'read');
  if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  try { return NextResponse.json(await listWorkspaceRevisions(auth.user.id, id), { headers: { 'Cache-Control': 'private, no-store' } }); }
  catch (error) { return fail(error); }
}
export async function POST(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'write');
  if (!access) return NextResponse.json({ error: 'Workspace edit access required.' }, { status: 403 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'A revision and expected revision are required.' }, { status: 400 });
  try {
    const data = await restoreWorkspaceRevision(auth.user.id, id, body.revision, body.expected_revision);
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return fail(error); }
}
