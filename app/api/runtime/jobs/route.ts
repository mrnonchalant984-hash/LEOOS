import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const projectId = req.nextUrl.searchParams.get('project_id');
  if (projectId) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
    const access = await getProjectAccess(auth.user.id, auth.profile, projectId, 'read');
    if (!access) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    const workspaceId = access.id;
    req.nextUrl.searchParams.set('project_id', workspaceId);
  }
  const requested = Number(req.nextUrl.searchParams.get('limit') || 20);
  const limit = Number.isInteger(requested) ? Math.min(50, Math.max(1, requested)) : 20;
  let query = adminSupabase().from('private_runtime_jobs')
    .select('id,kind,operation,status,metadata,result,error,created_at,started_at,completed_at,project_id')
    .eq('owner_id', auth.user.id).eq('kind', 'browser').eq('operation', 'computer_use');
  if (projectId) query = query.eq('project_id', projectId);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(limit);
  if (error) return NextResponse.json({ error: 'Browser test history is unavailable.' }, { status: 503 });
  const jobs = await Promise.all((data || []).map(async row => {
    const metadata = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
      ? row.metadata as Record<string, unknown> : {};
    let browserResult: Record<string, unknown> | null = null;
    const stdout = row.result && typeof row.result === 'object' ? (row.result as Record<string, unknown>).stdout : null;
    if (typeof stdout === 'string') {
      try {
        const parsed = JSON.parse(stdout);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) browserResult = parsed as Record<string, unknown>;
      } catch { /* Preserve the status record without exposing unparsed runner output. */ }
    }
    let screenshot: { url: string; mime_type: string; created_at: string } | null = null;
    if (typeof metadata.screenshot_path === 'string' && metadata.screenshot_path.startsWith(`browser-artifacts/${auth.user.id}/${row.id}/`)) {
      const signed = await adminSupabase().storage.from('leo-files').createSignedUrl(metadata.screenshot_path, 3600);
      if (!signed.error && signed.data?.signedUrl) screenshot = {
        url: signed.data.signedUrl,
        mime_type: typeof metadata.screenshot_mime === 'string' ? metadata.screenshot_mime : 'image/jpeg',
        created_at: typeof metadata.screenshot_saved_at === 'string' ? metadata.screenshot_saved_at : '',
      };
    }
    return {
      id: row.id, status: row.status, error: row.error, created_at: row.created_at,
      started_at: row.started_at, completed_at: row.completed_at,
      project_id: typeof metadata.project_id === 'string' ? metadata.project_id : null,
      task_summary: typeof metadata.task_summary === 'string' ? metadata.task_summary : '',
      result: browserResult, steps: Array.isArray(browserResult?.step_log) ? browserResult.step_log : [], screenshot,
    };
  }));
  return NextResponse.json({ jobs }, { headers: { 'Cache-Control': 'private, no-store' } });
}
