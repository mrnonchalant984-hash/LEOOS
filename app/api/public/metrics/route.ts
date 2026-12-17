import { NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const db = adminSupabase();
    const { count, error } = await db
      .from('profiles')
      .select('id', { count: 'exact', head: true });

    if (error || typeof count !== 'number') {
      return NextResponse.json({ error: 'Registered user count is temporarily unavailable.' }, {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    return NextResponse.json({
      registeredUsers: count,
      definition: 'Total registered Braverton accounts recorded in the profiles table.',
    }, { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=300' } });
  } catch {
    return NextResponse.json({ error: 'Registered user count is temporarily unavailable.' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
