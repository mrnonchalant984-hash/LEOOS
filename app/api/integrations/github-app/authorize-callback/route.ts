import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/auth';
import { sealConnectionConfig } from '@/lib/integrations/customer-connections';

export const runtime = 'nodejs';

function redirect(request: NextRequest, status: string, returnTo = '/integrations') {
  const target = new URL(returnTo === '/app' ? '/app' : '/integrations', request.nextUrl.origin);
  target.searchParams.set('oauth', status);
  target.searchParams.set('provider', 'github');
  const response = NextResponse.redirect(target, { status: 303 });
  response.cookies.set('braverton_github_app_state', '', {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
    path: '/api/integrations/github-app', maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') || '';
  const state = request.nextUrl.searchParams.get('state') || '';
  if (request.nextUrl.searchParams.get('error')) return redirect(request, 'denied');
  if (!code || code.length > 2000 || !state || state.length > 300) return redirect(request, 'github_app_invalid_authorization');
  if (request.cookies.get('braverton_github_app_state')?.value !== state) {
    return redirect(request, 'github_app_invalid_or_expired_state');
  }

  const db = adminSupabase();
  const stateHash = createHash('sha256').update(state).digest('hex');
  const { data: stateRow, error: stateError } = await db.from('integration_oauth_states')
    .select('id,user_id,label,metadata')
    .eq('state_hash', stateHash)
    .eq('provider', 'github')
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  if (stateError || !stateRow || stateRow.metadata?.auth_method !== 'github_app_installation') {
    return redirect(request, 'github_app_invalid_or_expired_state');
  }
  const returnTo = stateRow.metadata?.return_to === '/app' ? '/app' : '/integrations';
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET?.trim() || '';
  const callbackUrl = process.env.GITHUB_APP_OAUTH_CALLBACK_URL?.trim() || new URL('/api/integrations/github-app/authorize-callback', request.nextUrl.origin).toString();
  if (!/^Iv1\.[A-Za-z0-9]+$/.test(clientId) || !clientSecret || !callbackUrl.startsWith('https://') && process.env.NODE_ENV === 'production') {
    return redirect(request, 'github_app_oauth_not_configured', returnTo);
  }

  try {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Braverton-GitHub-App' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: callbackUrl }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const tokenPayload = await tokenResponse.json().catch(() => ({})) as { access_token?: string; error?: string };
    if (!tokenResponse.ok || typeof tokenPayload.access_token !== 'string' || !tokenPayload.access_token) {
      return redirect(request, 'github_app_user_authorization_failed', returnTo);
    }

    const identityResponse = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenPayload.access_token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'Braverton-GitHub-App',
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!identityResponse.ok) return redirect(request, 'github_app_user_identity_failed', returnTo);
    const identity = await identityResponse.json() as { id?: number; login?: string };
    if (!Number.isSafeInteger(identity.id) || !identity.login) return redirect(request, 'github_app_user_identity_failed', returnTo);

    const previousMetadata = stateRow.metadata && typeof stateRow.metadata === 'object'
      ? stateRow.metadata as Record<string, unknown> : {};
    const metadata = {
      auth_method: 'github_app_installation',
      return_to: returnTo,
      github_app_user_token_ciphertext: sealConnectionConfig({ token: tokenPayload.access_token }),
      github_app_user_id: String(identity.id),
      github_app_user_login: identity.login,
      github_app_user_authorized_at: new Date().toISOString(),
      ...(previousMetadata.return_to === '/app' ? { return_to: '/app' } : {}),
    };
    const { data: updated, error: updateError } = await db.from('integration_oauth_states')
      .update({ metadata })
      .eq('id', stateRow.id)
      .eq('user_id', stateRow.user_id)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .select('id')
      .maybeSingle();
    if (updateError || !updated) return redirect(request, 'github_app_authorization_state_failed', returnTo);

    const slug = process.env.GITHUB_APP_SLUG?.trim() || '';
    if (!/^[a-z0-9-]{1,100}$/i.test(slug)) return redirect(request, 'github_app_oauth_not_configured', returnTo);
    const installationUrl = new URL(`https://github.com/apps/${slug}/installations/new`);
    installationUrl.searchParams.set('state', state);
    return NextResponse.redirect(installationUrl, { status: 303 });
  } catch {
    return redirect(request, 'github_app_user_authorization_failed', returnTo);
  }
}
