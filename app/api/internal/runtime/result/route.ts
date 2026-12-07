import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET || '';
  if (secret.length < 32) return NextResponse.json({ error: 'Runtime callback is not configured.' }, { status: 503 });
  const body = await req.json().catch(() => null) as any;
  if (!body || typeof body.job_id !== 'string' || typeof body.user_id !== 'string' ||
      !['completed', 'failed'].includes(body.status) || typeof body.signature !== 'string') {
    return NextResponse.json({ error: 'Invalid runtime result.' }, { status: 400 });
  }
  const expected = createHmac('sha256', secret).update(`${body.job_id}.${body.user_id}.result`).digest();
  let supplied: Buffer;
  try { supplied = Buffer.from(body.signature, 'hex'); }
  catch { return NextResponse.json({ error: 'Invalid runtime signature.' }, { status: 403 }); }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return NextResponse.json({ error: 'Invalid runtime signature.' }, { status: 403 });
  }

  const result = body.result && typeof body.result === 'object' ? body.result : {};
  const stdout = typeof result.stdout === 'string' ? result.stdout.slice(0, 50000) : '';
  const stderr = typeof result.stderr === 'string' ? result.stderr.slice(0, 20000) : '';
  const exitCode = Number.isInteger(result.exit_code) ? result.exit_code : 1;
  // The process exit code is authoritative: never persist a false green result
  // merely because a runner callback labels a non-zero execution as completed.
  const finalStatus = exitCode === 0 && body.status === 'completed' ? 'completed' : 'failed';
  const safeResult = {
    stdout,
    stderr,
    exit_code: exitCode,
    duration_ms: Number.isFinite(result.duration_ms) ? Math.max(0, result.duration_ms) : 0,
    provider: 'github_actions',
  };
  const db = adminSupabase();
  let screenshotPath: string | null = null;
  const screenshotBase64 = typeof result.screenshot_base64 === 'string' ? result.screenshot_base64 : '';
  if (screenshotBase64 && screenshotBase64.length <= 1_500_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(screenshotBase64)) {
    try {
      const screenshot = Buffer.from(screenshotBase64, 'base64');
      if (screenshot.length <= 1_100_000 && screenshot.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
        screenshotPath = `browser-artifacts/${body.user_id}/${body.job_id}/final.jpg`;
        const upload = await db.storage.from('leo-files').upload(screenshotPath, screenshot, { contentType: 'image/jpeg', upsert: false, cacheControl: 'private, no-store' });
        if (upload.error) screenshotPath = null;
      }
    } catch { screenshotPath = null; }
  }
  const { data, error } = await db.from('private_runtime_jobs')
    .update({
      status: finalStatus,
      result: safeResult,
      error: finalStatus === 'failed' ? (stderr.slice(0, 1000) || (exitCode !== 0 ? `Runtime process exited with code ${exitCode}.` : 'Runtime job failed.')) : null,
      completed_at: new Date().toISOString(),
    })
    .eq('id', body.job_id)
    .eq('owner_id', body.user_id)
    .in('status', ['running', 'queued'])
    .select('id,storage_path,metadata')
    .maybeSingle();
  if (error || !data) {
    if (screenshotPath) await db.storage.from('leo-files').remove([screenshotPath]).catch(() => undefined);
    return NextResponse.json({ error: 'Job result could not be saved; job may be expired or already completed.' }, { status: 409 });
  }
  if (screenshotPath) {
    const currentMetadata = data.metadata && typeof data.metadata === 'object' && !Array.isArray(data.metadata) ? data.metadata : {};
    await db.from('private_runtime_jobs').update({ metadata: { ...currentMetadata, screenshot_path: screenshotPath, screenshot_mime: 'image/jpeg', screenshot_saved_at: new Date().toISOString() } }).eq('id', body.job_id).eq('owner_id', body.user_id);
  }
  if (data.storage_path) {
    await db.storage.from('leo-files').remove([data.storage_path]).catch(() => undefined);
  }
  return NextResponse.json({ ok: true });
}
