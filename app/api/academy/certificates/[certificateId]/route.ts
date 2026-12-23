import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';
import { enforceIpRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ certificateId: string }> }) {
  const limited = await enforceIpRateLimit(_req, 'academy-certificate-verification', 60, 60);
  if (limited) return limited;
  const { certificateId } = await params;
  if (!/^BRV-[A-F0-9]{16}$/i.test(certificateId)) return NextResponse.json({ error: 'Certificate not found.' }, { status: 404 });
  try {
    const { data, error } = await adminSupabase().from('academy_certificates')
      .select('public_id,course_slug,issued_at,revoked_at,assessment_attempt_id')
      .eq('public_id', certificateId.toUpperCase()).maybeSingle();
    if (error || !data || data.revoked_at) return NextResponse.json({ error: 'Certificate not found or no longer valid.' }, { status: 404 });
    const { data: attempt } = await adminSupabase().from('academy_assessment_attempts')
      .select('score,passed,submitted_at').eq('id', data.assessment_attempt_id).maybeSingle();
    if (!attempt?.passed) return NextResponse.json({ error: 'Certificate verification failed.' }, { status: 404 });
    return NextResponse.json({
      valid: true, certificate_id: data.public_id, course_slug: data.course_slug,
      issued_at: data.issued_at, assessment: { score: attempt.score, passed: attempt.passed, submitted_at: attempt.submitted_at },
      issuer: 'Braverton Academy',
    }, { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } });
  } catch {
    return NextResponse.json({ error: 'Certificate verification is temporarily unavailable.' }, { status: 503 });
  }
}
