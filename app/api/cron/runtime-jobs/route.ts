import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GitHub-hosted jobs have a 20-minute workflow limit. Reconcile jobs that
// never delivered a signed callback after a conservative 30-minute grace period.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET || '';
  if (secret.length < 32 || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const db = adminSupabase();
  const { data: stale, error } = await db
    .from('private_runtime_jobs')
    .select('id, storage_path')
    .in('status', ['queued', 'running'])
    .lt('created_at', cutoff)
    .limit(100);

  if (error) return NextResponse.json({ error: 'Runtime reconciliation query failed.' }, { status: 500 });

  let reconciled = 0;
  for (const job of stale || []) {
    const { data: updated, error: updateError } = await db
      .from('private_runtime_jobs')
      .update({
        status: 'failed',
        error: 'Runtime job exceeded its execution window without a verified result callback.',
        completed_at: new Date().toISOString(),
      })
      .eq('id', job.id)
      .in('status', ['queued', 'running'])
      .select('id')
      .maybeSingle();

    if (updateError || !updated) continue;
    reconciled += 1;
    if (job.storage_path) {
      await db.storage.from('leo-files').remove([job.storage_path]);
    }
  }

  return NextResponse.json({ ok: true, inspected: stale?.length || 0, reconciled });
}
