import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { downloadWorkspaceArchive, getWorkspaceManifest, WorkspaceSourceError } from '@/lib/workspace-source';
import { queueGitHubRuntimeJob } from '@/lib/runtime/github-actions';
import { detectWorkspaceRuntime, resolveWorkspaceRuntimeOperation } from '@/lib/runtime/workspace-adapter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
type Context = { params: Promise<{ id: string }> };
const allowed = new Set(['inspect', 'install', 'test', 'typecheck', 'lint', 'build', 'framework_build', 'framework_test', 'framework_check', 'git_status', 'git_diff']);

export async function POST(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const origin = req.headers.get('origin');
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: 'Cross-origin workspace execution is not permitted.' }, { status: 403 });
  const limited = await enforceUserRateLimit(auth.user.id, 'workspace-runtime', 8, 3600);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.operation !== 'string' || !allowed.has(body.operation)) return NextResponse.json({ error: 'Unsupported workspace runtime operation.' }, { status: 400 });
  const { id } = await params;
  try {
    const manifest = await getWorkspaceManifest(auth.user.id, id);
    if (!manifest.files.length) return NextResponse.json({ error: 'Upload project source files before running a workspace operation.' }, { status: 409 });
    const detectedRuntime = detectWorkspaceRuntime(manifest.files.map((file) => file.path));
    const directOperations = new Set(['inspect', 'framework_build', 'framework_test', 'framework_check', 'git_status', 'git_diff']);
    const operation: ReturnType<typeof resolveWorkspaceRuntimeOperation> = directOperations.has(body.operation)
      ? { supported: true, operation: body.operation }
      : resolveWorkspaceRuntimeOperation(detectedRuntime.id, body.operation as 'install' | 'test' | 'typecheck' | 'lint' | 'build');
    if (!operation.supported) {
      return NextResponse.json({
        error: operation.reason || 'This operation is not supported by the detected project runtime.',
        code: 'RUNTIME_OPERATION_UNSUPPORTED',
        runtime: detectedRuntime.id,
        manifest: detectedRuntime.manifest,
      }, { status: 422 });
    }
    const archive = await downloadWorkspaceArchive(auth.user.id, id);
    if (!archive.length || archive.length > 8 * 1024 * 1024) return NextResponse.json({ error: 'Workspace archive exceeds the 8 MB compressed GitHub Actions job limit.' }, { status: 413 });
    const job = await queueGitHubRuntimeJob({
      userId: auth.user.id,
      projectId: id,
      kind: 'workspace',
      operation: operation.operation,
      archive,
      metadata: {
        source_revision: manifest.revision,
        detected_runtime: detectedRuntime.id,
        runtime_manifest: detectedRuntime.manifest,
        requested_operation: body.operation,
        operation_note: operation.note || null,
      },
    });
    return NextResponse.json({
      data: {
        ...job,
        source_revision: manifest.revision,
        detected_runtime: detectedRuntime.id,
        runtime_manifest: detectedRuntime.manifest,
        requested_operation: body.operation,
        operation_note: operation.note || null,
        message: 'Workspace job queued on an ephemeral GitHub-hosted runner using the detected project runtime.',
      },
    }, { status: 202, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof WorkspaceSourceError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Workspace runtime could not be queued.' }, { status: 503 });
  }
}
