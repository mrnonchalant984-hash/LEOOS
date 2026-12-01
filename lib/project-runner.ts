import JSZip from 'jszip';
import { adminSupabase } from '@/lib/auth';

export const PROJECT_RUNNER_OPERATIONS = ['install', 'test', 'typecheck', 'lint', 'build'] as const;
export type ProjectRunnerOperation = (typeof PROJECT_RUNNER_OPERATIONS)[number];

/** Queue MCP project operations on the private GitHub Actions runtime. */
export async function runProjectRunnerOperation(input: {
  ownerId: string;
  projectId: string;
  files: Record<string, unknown>;
  operation: ProjectRunnerOperation;
}) {
  try {
    const zip = new JSZip();
    let count = 0;
    for (const [path, value] of Object.entries(input.files || {})) {
      if (!path || path.startsWith('/') || path.split('/').some((part) => !part || part === '..') || /(^|\/)(\.env(?:\..*)?|.*\.(?:pem|key|p12|pfx))$/i.test(path)) {
        throw new Error('Project contains an unsafe path or secret-like file.');
      }
      if (typeof value !== 'string') continue;
      if (Buffer.byteLength(value) > 1024 * 1024) throw new Error(`Project file ${path} exceeds the 1 MB per-file limit.`);
      zip.file(path, value);
      count += 1;
    }
    if (!count) throw new Error('Project has no text source files to execute.');
    const archive = Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 5 } }));
    const { queueGitHubRuntimeJob } = await import('./runtime/github-actions.ts');
    const job = await queueGitHubRuntimeJob({ userId: input.ownerId, kind: 'workspace', operation: input.operation, archive, projectId: input.projectId, metadata: { source: 'mcp_project_runner' } });
    return { data: { ...job, status: 'queued', message: 'Project operation queued on an ephemeral GitHub-hosted runner. Poll the runtime job status endpoint for the result.' }, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Project operation could not be queued.' };
  }
}

/** Read one workspace operation result, strictly scoped to its authenticated owner. */
export async function getProjectRunnerOperationStatus(input: {
  ownerId: string;
  projectId: string;
  jobId: string;
}) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.projectId) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.jobId)) {
    return { data: null, error: 'Provide valid project and runtime job IDs.' };
  }
  const { data: job, error } = await adminSupabase().from('private_runtime_jobs')
    .select('id,project_id,kind,operation,status,metadata,result,error,created_at,started_at,completed_at,expires_at')
    .eq('id', input.jobId).eq('owner_id', input.ownerId).eq('kind', 'workspace').maybeSingle();
  if (error || !job) return { data: null, error: error || 'Project operation not found for this account.' };
  if (job.project_id && job.project_id !== input.projectId) return { data: null, error: 'Project operation not found for this account.' };
  if ((job.metadata as Record<string, unknown> | null)?.source !== 'mcp_project_runner') {
    return { data: null, error: 'This job is not a project validation operation.' };
  }
  const result = job.result && typeof job.result === 'object' ? job.result as Record<string, unknown> : {};
  const exitCode = Number.isInteger(result.exit_code) ? Number(result.exit_code) : null;
  return {
    data: {
      job_id: job.id,
      project_id: job.project_id || input.projectId,
      operation: job.operation,
      status: job.status,
      succeeded: job.status === 'completed' && exitCode === 0,
      result: {
        stdout: typeof result.stdout === 'string' ? result.stdout.slice(0, 50_000) : '',
        stderr: typeof result.stderr === 'string' ? result.stderr.slice(0, 20_000) : '',
        exit_code: exitCode,
        duration_ms: Number.isFinite(result.duration_ms) ? Math.max(0, Number(result.duration_ms)) : null,
      },
      error: typeof job.error === 'string' ? job.error.slice(0, 2_000) : null,
      created_at: job.created_at,
      started_at: job.started_at,
      completed_at: job.completed_at,
      expires_at: job.expires_at,
    },
    error: null,
  };
}
