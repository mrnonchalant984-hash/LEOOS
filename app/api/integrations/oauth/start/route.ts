import { randomBytes, createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
const providers = ['github', 'vercel', 'firebase', 'youtube', 'gmail', 'meta', 'whatsapp_business'] as const;
type OAuthProvider = typeof providers[number];
const scopes: Record<OAuthProvider, string[]> = {
  github: ['read:user', 'user:email', 'repo'],
  vercel: ['openid', 'email', 'profile'],
  firebase: ['https://www.googleapis.com/auth/cloud-platform', 'https://www.googleapis.com/auth/firebase'],
  youtube: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'],
  gmail: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.send'],
  meta: ['public_profile', 'pages_show_list', 'pages_read_engagement', 'read_insights'],
  whatsapp_business: ['public_profile', 'business_management', 'whatsapp_business_management', 'whatsapp_business_messaging'],
};
function callbackUrl(request: NextRequest) {
  const configured = process.env.INTEGRATION_OAUTH_CALLBACK_URL;
  if (configured) return new URL(configured).toString();
  return new URL('/api/integrations/oauth/callback', request.nextUrl.origin).toString();
}
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Request origin is invalid.' }, { status: 403 });
  }
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Sign in before connecting an account.' }, { status: 401 });
  const showTechnicalDetails = isPlatformOwner(ctx.profile) || ctx.profile.role === 'support_admin';
  const limited = await enforceUserRateLimit(ctx.user.id, 'integration-oauth-start', 10, 60);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!providers.includes(body?.provider)) return NextResponse.json({ error: 'OAuth is not available for this provider.' }, { status: 400 });
  const provider = body.provider as OAuthProvider;
  const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 100) : `My ${provider}`;
  const projectId = provider === 'firebase' && typeof body.project_id === 'string' ? body.project_id.trim() : '';
  const returnTo = body.return_to === '/app' ? '/app' : '/integrations';
  if (provider === 'firebase' && !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) {
    return NextResponse.json({ error: 'Enter a valid Firebase project ID before connecting.' }, { status: 400 });
  }
  const redirectUri = callbackUrl(request);
  if (process.env.NODE_ENV === 'production' && !process.env.INTEGRATION_OAUTH_CALLBACK_URL) return NextResponse.json({ error: showTechnicalDetails ? 'Set INTEGRATION_OAUTH_CALLBACK_URL to the exact registered HTTPS callback URL before enabling OAuth in production.' : 'This connection is coming soon. Contact support to enable it.' }, { status: 503 });
  if (process.env.NODE_ENV === 'production' && !redirectUri.startsWith('https://')) return NextResponse.json({ error: showTechnicalDetails ? 'Production OAuth callbacks must use HTTPS.' : 'This connection is temporarily unavailable. Contact support to enable it.' }, { status: 503 });
  const clientId = provider === 'github' ? process.env.GITHUB_OAUTH_CLIENT_ID : provider === 'vercel' ? process.env.VERCEL_OAUTH_CLIENT_ID : provider === 'meta' || provider === 'whatsapp_business' ? process.env.META_APP_ID : process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = provider === 'github' ? process.env.GITHUB_OAUTH_CLIENT_SECRET : provider === 'vercel' ? process.env.VERCEL_OAUTH_CLIENT_SECRET : provider === 'meta' || provider === 'whatsapp_business' ? process.env.META_APP_SECRET : process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) return NextResponse.json({ error: showTechnicalDetails ? `Missing OAuth client ID or secret for ${provider}.` : 'This connection is coming soon. Contact support to enable it.' }, { status: 503 });
  let resourceId: string | null = null;
  if (provider === 'whatsapp_business') {
    const rawResourceId = typeof body.resource_id === 'string' ? body.resource_id.trim() : '';
    if (!/^\d{5,32}$/.test(rawResourceId)) {
      return NextResponse.json({ error: 'Enter the WhatsApp phone-number ID or business resource ID before reconnecting.' }, { status: 400 });
    }
    resourceId = rawResourceId;
  }
  const state = randomBytes(32).toString('base64url');
  const { error } = await adminSupabase().from('integration_oauth_states').insert({
    state_hash: createHash('sha256').update(state).digest('hex'), user_id: ctx.user.id,
    provider, label, expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), metadata: { return_to: returnTo, ...(resourceId ? { resource_id: resourceId } : {}), ...(projectId ? { project_id: projectId } : {}) },
  });
  if (error) return NextResponse.json({ error: showTechnicalDetails ? 'OAuth state storage is unavailable. Apply the integration OAuth migration and retry.' : 'Connection setup is temporarily unavailable. Contact support to enable this service.' }, { status: 503 });
  const url = new URL(provider === 'github' ? 'https://github.com/login/oauth/authorize' : provider === 'vercel' ? 'https://vercel.com/oauth/authorize' : provider === 'meta' || provider === 'whatsapp_business' ? `https://www.facebook.com/${process.env.META_GRAPH_VERSION || 'v23.0'}/dialog/oauth` : 'https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  if (provider === 'vercel') {
    url.searchParams.set('next', `${redirectUri}?state=${encodeURIComponent(state)}`);
  } else {
    url.searchParams.set('state', state);
  }
  if (provider === 'github') url.searchParams.set('scope', scopes[provider].join(' '));
  else if (provider === 'vercel') url.searchParams.set('scope', scopes[provider].join(' '));
  else if (provider === 'meta' || provider === 'whatsapp_business') {
    url.searchParams.set('response_type', 'code'); url.searchParams.set('scope', scopes[provider].join(','));
  } else {
    url.searchParams.set('response_type', 'code'); url.searchParams.set('scope', scopes[provider].join(' '));
    url.searchParams.set('access_type', 'offline'); url.searchParams.set('prompt', 'consent');
    url.searchParams.set('include_granted_scopes', 'true');
  }
  const response = NextResponse.json({ authorizationUrl: url.toString(), provider, expiresInSeconds: 600 }, { headers: { 'Cache-Control': 'no-store' } });
  // Bind the authorization response to the browser that initiated this OAuth state.
  response.cookies.set('braverton_integration_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/integrations/oauth',
    maxAge: 600,
  });
  return response;
}
