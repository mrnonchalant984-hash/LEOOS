import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { listWorkspaceRevisions, restoreWorkspaceRevision, WorkspaceSourceError } from '@/lib/workspace-source';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

function failure(error: unknown) {
  return NextResponse.json(
    { error: error instanceof Error ? error.message : 'Workspace history operation failed.' },
    { status: error instanceof WorkspaceSourceError ? error.status : 500, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function GET(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  try {
    const history = await listWorkspaceRevisions(auth.user.id, id);
    return NextResponse.json(history, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return failure(error); }
}

export async function POST(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body || !Number.isSafeInteger(Number(body.revision)) || !Number.isSafeInteger(Number(body.expectedRevision))) {
    return NextResponse.json({ error: 'A target revision and current revision are required.' }, { status: 400 });
  }
  try {
    const data = await restoreWorkspaceRevision(auth.user.id, id, body.revision, body.expectedRevision);
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return failure(error); }
}
