import { createClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { AUTH_COOKIE } from '@/lib/auth-cookies';

async function sha256(value: string) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export { AUTH_COOKIE } from '@/lib/auth-cookies';

function getBearer(req: NextRequest) {
  const header = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  return header || req.cookies.get('leo_access_token')?.value || null;
}

export async function getUserFromRequest(req: NextRequest) {
  const token = getBearer(req);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !key) return null;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await client.auth.getUser(token);
  if (data.user) return data.user;
  // Refresh tokens rotate. The root proxy persists rotated cookies before routes
  // run; refreshing here would invalidate the browser's old refresh cookie.
  return null;
}

export const getAdminSupabase = () => adminSupabase();

export function adminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function isPlatformOwner(profile: { role?: string | null; email?: string | null } | null | undefined) {
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  // Fail closed: an unset owner identity must never silently fall back to a baked-in email.
  if (!ownerEmail) return false;
  return profile?.role === 'owner' && profile.email?.toLowerCase() === ownerEmail;
}

export async function getProfile(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) return null;

  const db = adminSupabase();
  const { data: existing, error: readError } = await db
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();
  if (readError) throw readError;
  if (existing) return { user, profile: existing };

  // Older accounts can exist without a matching public profile row if the
  // auth-user trigger was not installed when they were created. Restore only
  // a basic user profile; never assign owner/admin privileges here.
  const metadataName = typeof user.user_metadata?.full_name === 'string'
    ? user.user_metadata.full_name.trim()
    : '';
  const fallbackName = user.email?.split('@')[0] || 'New user';
  const { error: insertError } = await db.from('profiles').upsert({
    id: user.id,
    email: user.email ?? null,
    full_name: metadataName || fallbackName,
    role: 'user',
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (insertError) throw insertError;

  // Upsert is keyed by profiles.id (the exact auth.users.id), so concurrent
  // first-login requests converge on one row without changing an existing role.
  // Re-read briefly because replicas/connection timing can make the first read
  // after a successful upsert temporarily return no row.
  for (const delayMs of [0, 40, 120]) {
    if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
    const { data: restored, error: restoredReadError } = await db
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();
    if (restoredReadError) throw restoredReadError;
    if (restored) return { user, profile: restored };
  }
  throw new Error('Authenticated profile row is still missing after idempotent initialization.');

}

export async function isTrustedAdminDevice(req: NextRequest, userId: string, db = adminSupabase()) {
  const token = req.cookies.get('leo_admin_device')?.value;
  if (!token) return false;
  try {
    const [tokenHash, userAgentHash] = await Promise.all([
      sha256(token),
      sha256(req.headers.get('user-agent') || 'unknown'),
    ]);
    const { data: device } = await db.from('admin_trusted_devices')
      .select('id,expires_at,user_agent_hash')
      .eq('user_id', userId)
      .eq('token_hash', tokenHash)
      .maybeSingle();
    if (!device || new Date(device.expires_at) <= new Date()) return false;
    if (device.user_agent_hash && device.user_agent_hash !== userAgentHash) return false;
    await db.from('admin_trusted_devices').update({ last_used_at: new Date().toISOString() }).eq('id', device.id);
    return true;
  } catch {
    return false;
  }
}

export async function requireOwner(req: NextRequest, options: { allowUntrustedForSetup?: boolean } = {}) {
  const ctx = await getProfile(req);
  if (!ctx || !isPlatformOwner(ctx.profile)) return null;
  if (ctx.profile.twofa_verified && !options.allowUntrustedForSetup && !await isTrustedAdminDevice(req, ctx.user.id)) return null;
  return ctx;
}


/** Server-verified support staff access. Owner identity still uses the configured email + DB role,
 * and owner 2FA trusted-device checks remain enforced. */
export async function requireSupportStaff(req: NextRequest) {
  const owner = await requireOwner(req);
  if (owner) return { ...owner, isOwner: true };
  const ctx = await getProfile(req);
  if (!ctx || ctx.profile.role !== 'support_admin') return null;
  if (ctx.profile.twofa_verified && !await isTrustedAdminDevice(req, ctx.user.id)) return null;
  return { ...ctx, isOwner: false };
}

export async function getUserAccess() {
  const jar = await cookies();
  const token = jar.get('leo_access_token')?.value;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !key) return null;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData } = await client.auth.getUser(token);
  if (!userData.user) return null;
  const db = adminSupabase();
  const [{ data: profile }, { data: subscription }, { data: features }] = await Promise.all([
    db.from('profiles').select('*').eq('id', userData.user.id).maybeSingle(),
    db.from('subscriptions').select('*').eq('user_id', userData.user.id).eq('status', 'active').or('starts_at.is.null,starts_at.lte.' + new Date().toISOString()).or('current_period_start.is.null,current_period_start.lte.' + new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('feature_access').select('*').eq('user_id', userData.user.id).eq('has_access', true)
  ]);
  const subscriptionEnd = subscription?.ends_at || subscription?.current_period_end;
  const now = new Date();
  const subscriptionStart = subscription?.starts_at || subscription?.current_period_start;
  const activeSubscription = subscription && (!subscriptionStart || new Date(subscriptionStart) <= now) && (!subscriptionEnd || new Date(subscriptionEnd) > now) ? subscription : null;
  const activeFeatures = (features || []).filter(feature => !feature.expires_at || new Date(feature.expires_at) > new Date());
  return { user: userData.user, profile, subscription: activeSubscription, features: activeFeatures };
}
