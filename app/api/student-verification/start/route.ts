import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import {
  deriveStudidToken,
  signStudidState,
  STUDID_STATE_COOKIE,
} from '@/lib/student-verification';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return NextResponse.json({ error: 'Sign in to verify your student status.' }, { status: 401 });

    const limited = await enforceUserRateLimit(user.id, 'studid-student-verification', 3, 60);
    if (limited) return limited;

    const secret = process.env.STUDID_SECRET;
    if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
      return NextResponse.json({ error: 'Student verification is temporarily unavailable.' }, { status: 503 });
    }

    const configured = process.env.NEXT_PUBLIC_SITE_URL;
    const origin = configured ? new URL(configured).origin : req.nextUrl.origin;
    if (process.env.NODE_ENV === 'production' && !origin.startsWith('https://')) {
      return NextResponse.json({ error: 'Secure student verification is unavailable.' }, { status: 503 });
    }

    const nonce = randomBytes(32).toString('base64url');
    const secretToken = deriveStudidToken(secret, nonce);
    const response = await fetch('https://api.studid.io/v2/auth/verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secretToken,
        redirectUrl: new URL('/student-verification/callback', origin).toString(),
        serviceName: 'Braverton',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || typeof result?.id !== 'string' || typeof result?.link !== 'string') {
      console.error('Studid verification start failed:', response.status);
      return NextResponse.json({ error: 'Studid could not start verification. Please try again.' }, { status: 502 });
    }

    const state = signStudidState({ id: result.id, nonce, userId: user.id }, secret);
    const next = NextResponse.json({ link: result.link }, {
      headers: { 'Cache-Control': 'no-store' },
    });
    next.cookies.set(STUDID_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/student-verification/complete',
      maxAge: 60 * 60,
    });
    return next;
  } catch (error) {
    console.error('Studid verification start error:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Student verification could not be started. Please try again.' }, { status: 500 });
  }
}
