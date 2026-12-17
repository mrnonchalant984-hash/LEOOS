import { NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const PAGE_SIZE = 1000;
const MAX_ROWS = 50000;
const ACTIVE_WINDOW_DAYS = 30;

export async function GET() {
  try {
    const db = adminSupabase();
    const since = new Date(Date.now() - ACTIVE_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const activeUserIds = new Set<string>();
    let rowsRead = 0;

    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await db
        .from('ai_usage')
        .select('user_id,created_at')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        return NextResponse.json({ error: 'Usage totals are temporarily unavailable.' }, {
          status: 503,
          headers: { 'Cache-Control': 'no-store' },
        });
      }

      const batch = data || [];
      rowsRead += batch.length;
      for (const row of batch) {
        if (typeof row.user_id === 'string' && row.user_id) activeUserIds.add(row.user_id);
      }
      if (batch.length < PAGE_SIZE) break;
    }

    if (rowsRead === MAX_ROWS) {
      return NextResponse.json({ error: 'Usage totals are being refreshed.' }, {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    return NextResponse.json({
      activeUsers: activeUserIds.size,
      activeWindowDays: ACTIVE_WINDOW_DAYS,
      definition: 'Distinct accounts with recorded Braverton AI activity in the last 30 days.',
    }, { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=300' } });
  } catch {
    return NextResponse.json({ error: 'Usage totals are temporarily unavailable.' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
