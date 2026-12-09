import { createHmac, timingSafeEqual } from 'node:crypto';

export const STUDENT_DISCOUNT_PERCENT = 40;
export const STUDENT_VERIFICATION_VALIDITY_DAYS = 365;
export const STUDID_STATE_COOKIE = 'braverton_studid_state';

export type StudidSession = {
  test?: boolean;
  entityId?: unknown;
  authIdentifier?: unknown;
  affiliations?: unknown;
};

export function hasStudentAffiliation(affiliations: unknown): boolean {
  if (!Array.isArray(affiliations)) return false;
  return affiliations.some((value) =>
    typeof value === 'string' && value.trim().toLowerCase() === 'student'
  );
}

export function calculateStudentPriceKobo(amountKobo: number): number {
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
    throw new Error('A valid positive checkout amount is required.');
  }
  const discounted = amountKobo * (100 - STUDENT_DISCOUNT_PERCENT) / 100;
  if (!Number.isSafeInteger(discounted) || discounted <= 0) {
    throw new Error('The discounted checkout amount is invalid.');
  }
  return discounted;
}

export function deriveStudidToken(secret: string, nonce: string): string {
  if (Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('STUDID_SECRET must contain at least 32 bytes.');
  }
  return createHmac('sha256', secret).update(`studid-verification:${nonce}`).digest('hex');
}

export function signStudidState(payload: { id: string; nonce: string; userId: string }, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyStudidState(value: string, secret: string): { id: string; nonce: string; userId: string } | null {
  const [encoded, supplied, extra] = value.split('.');
  if (!encoded || !supplied || extra) return null;
  const expected = createHmac('sha256', secret).update(encoded).digest();
  let received: Buffer;
  try { received = Buffer.from(supplied, 'base64url'); } catch { return null; }
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (typeof parsed.id !== 'string' || typeof parsed.nonce !== 'string' || typeof parsed.userId !== 'string') return null;
    return { id: parsed.id, nonce: parsed.nonce, userId: parsed.userId };
  } catch {
    return null;
  }
}

export function hashStudentIdentifier(identifier: string, secret: string): string {
  return createHmac('sha256', secret).update(`studid-identity:${identifier}`).digest('hex');
}
