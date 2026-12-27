import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';

/** Consume a shared Postgres user bucket. Fail closed if the limiter is unavailable. */
export async function enforceUserRateLimit(
  userId: string,
  bucket: string,
  limit: number,
  windowSeconds: number,
): Promise<NextResponse | null> {
  try {
    const db = adminSupabase();
    const primary = await db.rpc('consume_user_rate_limit', {
      p_user_id: userId,
      p_bucket: bucket,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });

    if (!primary.error) {
      if (primary.data === true) return null;
      return NextResponse.json(
        { error: 'Too many requests. Try again later.' },
        { status: 429, headers: { 'Retry-After': String(windowSeconds), 'Cache-Control': 'no-store' } },
      );
    }

    // Older production databases may have the shared subject-key limiter
    // without the later user-specific wrapper. Fall back only for a missing
    // RPC function; never bypass rate limiting on arbitrary database errors.
    console.error('[rate-limit] consume_user_rate_limit failed', { code: primary.error.code, message: primary.error.message });
    if (primary.error.code === 'PGRST202' || primary.error.code === '42883') {
      const fallback = await db.rpc('consume_rate_limit_bucket', {
        p_subject_key: `user:${userId}`,
        p_bucket: bucket,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      });
      if (!fallback.error) {
        if (fallback.data === true) return null;
        return NextResponse.json(
          { error: 'Too many requests. Try again later.' },
          { status: 429, headers: { 'Retry-After': String(windowSeconds), 'Cache-Control': 'no-store' } },
        );
      }
      console.error('[rate-limit] consume_rate_limit_bucket fallback failed', { code: fallback.error.code, message: fallback.error.message });
    }

    return NextResponse.json(
      { error: 'Rate limiting is temporarily unavailable. Try again shortly.' },
      { status: 503, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[rate-limit] user rate limiter threw', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json(
      { error: 'Rate limiting is temporarily unavailable. Try again shortly.' },
      { status: 503, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } },
    );
  }
}

function clientAddress(req: NextRequest) {
  // Prefer edge-provided client IP headers; do not trust the leftmost
  // user-supplied x-forwarded-for value when it can be spoofed.
  const edgeAddress = req.headers.get('cf-connecting-ip')?.trim()
    || req.headers.get('x-vercel-forwarded-for')?.split(',').at(-1)?.trim()
    || req.headers.get('x-real-ip')?.trim();
  const forwardedChain = req.headers.get('x-forwarded-for')?.split(',').map(value => value.trim()).filter(Boolean) || [];
  return edgeAddress || forwardedChain.at(-1) || 'unknown';
}

/** Shared serverless limiter for IP, organization, plan, provider, or API-key dimensions. */
export async function enforceDimensionRateLimit(
  req: NextRequest,
  subject: string,
  bucket: string,
  limit: number,
  windowSeconds: number,
): Promise<NextResponse | null> {
  const normalized = subject.trim().slice(0, 180);
  if (!normalized) return NextResponse.json({ error: 'Rate-limit subject is unavailable.' }, { status: 503 });
  try {
    const { data, error } = await adminSupabase().rpc('consume_rate_limit_bucket', {
      p_subject_key: normalized,
      p_bucket: bucket,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) return NextResponse.json({ error: 'Rate limiting is temporarily unavailable. Try again shortly.' }, { status: 503, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } });
    if (data !== true) return NextResponse.json({ error: 'Too many requests. Try again later.' }, { status: 429, headers: { 'Retry-After': String(windowSeconds), 'Cache-Control': 'no-store' } });
    return null;
  } catch {
    return NextResponse.json({ error: 'Rate limiting is temporarily unavailable. Try again shortly.' }, { status: 503, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } });
  }
}

export async function enforceIpRateLimit(req: NextRequest, bucket: string, limit: number, windowSeconds: number) {
  return enforceDimensionRateLimit(req, `ip:${clientAddress(req)}`, bucket, limit, windowSeconds);
}
