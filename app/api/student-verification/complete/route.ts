import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest, adminSupabase } from '@/lib/auth';
import {
  deriveStudidToken,
  hashStudentIdentifier,
  hasStudentAffiliation,
  STUDENT_VERIFICATION_VALIDITY_DAYS,
  STUDID_STATE_COOKIE,
  verifyStudidState,
} from '@/lib/student-verification';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Sign in to complete student verification.' }, { status: 401 });

  const secret = process.env.STUDID_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    return NextResponse.json({ error: 'Student verification is temporarily unavailable.' }, { status: 503 });
  }

  const stateCookie = req.cookies.get(STUDID_STATE_COOKIE)?.value || '';
  const state = verifyStudidState(stateCookie, secret);
  if (!state || state.userId !== user.id) {
    return NextResponse.json({ error: 'This verification session is invalid or has expired. Start again.' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const verificationId = typeof body?.verificationId === 'string' ? body.verificationId : '';
  if (!verificationId || verificationId !== state.id) {
    return NextResponse.json({ error: 'The university verification response did not match this session.' }, { status: 400 });
  }

  try {
    const token = deriveStudidToken(secret, state.nonce);
    const response = await fetch(`https://api.studid.io/v2/auth/verification/${encodeURIComponent(verificationId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.session || typeof result.session !== 'object') {
      return NextResponse.json({ error: 'Studid has not completed university verification yet. Please try again.' }, { status: 409 });
    }

    const session = result.session as {
      test?: unknown;
      entityId?: unknown;
      authIdentifier?: unknown;
      affiliations?: unknown;
    };
    if (session.test !== false) {
      return NextResponse.json({ error: 'Test verifications cannot qualify for the Braverton student discount.' }, { status: 403 });
    }
    if (typeof session.entityId !== 'string' || !session.entityId.trim()) {
      return NextResponse.json({ error: 'The institution could not be confirmed by Studid.' }, { status: 403 });
    }
    if (!hasStudentAffiliation(session.affiliations)) {
      return NextResponse.json({ error: 'Studid confirmed your institution, but did not confirm student status. The discount is available to verified students only.' }, { status: 403 });
    }

    const authIdentifier = typeof session.authIdentifier === 'string' ? session.authIdentifier.trim() : '';
    const authIdentifierHash = authIdentifier ? hashStudentIdentifier(authIdentifier, secret) : null;
    const verifiedAt = new Date();
    const expiresAt = new Date(verifiedAt.getTime() + STUDENT_VERIFICATION_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
    const db = adminSupabase();
    const { error } = await db.from('student_verifications').upsert({
      user_id: user.id,
      entity_id: session.entityId,
      auth_identifier_hash: authIdentifierHash,
      verified_at: verifiedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
    }, { onConflict: 'user_id' });

    if (error) {
      console.error('Studid verification persistence failed:', error.code || 'database_error');
      const message = error.code === '23505'
        ? 'This university identity has already been used for a Braverton student discount.'
        : 'Your verification could not be saved. Please try again.';
      return NextResponse.json({ error: message }, { status: error.code === '23505' ? 409 : 503 });
    }

    const next = NextResponse.json({
      verified: true,
      discountPercent: 40,
      expiresAt: expiresAt.toISOString(),
    }, { headers: { 'Cache-Control': 'no-store' } });
    next.cookies.set(STUDID_STATE_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/student-verification/complete', maxAge: 0 });
    return next;
  } catch (error) {
    console.error('Studid verification completion failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Student verification could not be completed. Please try again.' }, { status: 502 });
  }
}
