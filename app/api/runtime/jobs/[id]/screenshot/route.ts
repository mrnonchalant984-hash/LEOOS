import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getProfile(request);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid browser job ID.' }, { status: 400 });
  }

  const db = adminSupabase();
  const { data: job, error } = await db.from('private_runtime_jobs')
    .select('id,metadata')
    .eq('id', id)
    .eq('owner_id', auth.user.id)
    .eq('kind', 'browser')
    .maybeSingle();
  if (error || !job) return NextResponse.json({ error: 'Browser snapshot not found.' }, { status: 404 });

  const metadata = job.metadata && typeof job.metadata === 'object' && !Array.isArray(job.metadata)
    ? job.metadata as Record<string, unknown>
    : {};
  const path = typeof metadata.screenshot_path === 'string' ? metadata.screenshot_path : '';
  if (!path.startsWith(`browser-artifacts/${auth.user.id}/${id}/`)) {
    return NextResponse.json({ error: 'Browser snapshot is not available yet.' }, { status: 404 });
  }

  const mimeType = typeof metadata.screenshot_mime === 'string' && IMAGE_TYPES.has(metadata.screenshot_mime)
    ? metadata.screenshot_mime
    : 'image/jpeg';
  const { data: file, error: storageError } = await db.storage.from('leo-files').download(path);
  if (storageError || !file) return NextResponse.json({ error: 'Browser snapshot could not be loaded.' }, { status: 503 });

  return new NextResponse(await file.arrayBuffer(), {
    headers: {
      'Content-Type': mimeType,
      'Content-Disposition': 'inline; filename="browser-snapshot"',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Vary': 'Cookie',
    },
  });
}
