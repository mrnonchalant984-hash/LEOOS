import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { POST as resumeBramChat } from '@/app/api/chat/route';
import { createGitHubAppJwt } from '@/lib/mcp/github-app-auth';
import { openConnectionConfig, sealConnectionConfig } from '@/lib/integrations/customer-connections';

export const runtime = 'nodejs';

function redirect(request: NextRequest, status: string, returnTo = '/integrations') {
  const target = new URL(returnTo === '/app' ? '/app' : '/integrations', request.nextUrl.origin);
  target.searchParams.set('oauth', status);
  target.searchParams.set('provider', 'github');
  return NextResponse.redirect(target, { status: 303 });
}

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get('state') || '';
  const installationId = request.nextUrl.searchParams.get('installation_id') || '';
  const setupAction = request.nextUrl.searchParams.get('setup_action') || '';
  if (!state || state.length > 300 || !/^\d{1,20}$/.test(installationId) || !['install', 'update'].includes(setupAction)) {
    return redirect(request, 'github_app_invalid_callback');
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
  const { data: consumed } = await db.from('integration_oauth_states')
    .update({ used_at: new Date().toISOString() })
    .eq('id', stateRow.id)
    .is('used_at', null)
    .select('id')
    .maybeSingle();
  if (!consumed) return redirect(request, 'github_app_state_already_used', returnTo);

  const appId = process.env.GITHUB_APP_ID?.trim() || '';
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim() || '';
  if (!/^\d{1,20}$/.test(appId) || !privateKey) return redirect(request, 'github_app_not_configured', returnTo);

  let verificationStage = 'jwt_signing';
  try {
    const jwt = createGitHubAppJwt(appId, privateKey);
    verificationStage = 'installation_lookup';
    const response = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}`, {
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'Braverton-GitHub-App',
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return redirect(request, response.status === 404 ? 'github_app_installation_not_found' : 'github_app_verification_failed', returnTo);
    const installation = await response.json() as {
      id?: number;
      app_id?: number;
      account?: { id?: number; login?: string; type?: string };
      repository_selection?: string;
      permissions?: Record<string, string>;
      suspended_at?: string | null;
    };
    const account = installation.account;
    const permissions = installation.permissions || {};
    const canCreateRepositories = permissions.repository_creation === 'write' || permissions.administration === 'write';
    if (Number(installation.id) !== Number(installationId)
      || Number(installation.app_id) !== Number(appId)
      || !account?.login
      || !Number.isFinite(Number(account.id))
      || installation.suspended_at
      || permissions.contents !== 'write'
      || !canCreateRepositories) {
      return redirect(request, 'github_app_permissions_incomplete', returnTo);
    }

    // Bind the App installation to a GitHub identity independently authenticated
    // by this same Braverton user. App-JWT lookup alone proves only that the App
    // can see the installation; it does not prove this user controls it.
    const { data: identityRows, error: identityRowsError } = await db.from('user_integrations')
      .select('credential_ciphertext,metadata,status')
      .eq('user_id', stateRow.user_id)
      .eq('provider', 'github')
      .eq('status', 'verified')
      .order('created_at', { ascending: false })
      .limit(20);
    if (identityRowsError) throw new Error('Could not load the authenticated GitHub identity for installation ownership verification.');
    let installationOwnedByUser = false;
    for (const identityRow of identityRows || []) {
      try {
        const identityMetadata = identityRow.metadata && typeof identityRow.metadata === 'object'
          ? identityRow.metadata as Record<string, unknown> : {};
        if (identityMetadata.auth_method === 'github_app' || !identityRow.credential_ciphertext) continue;
        const identityConfig = openConnectionConfig(String(identityRow.credential_ciphertext));
        const userToken = typeof identityConfig.token === 'string' ? identityConfig.token : '';
        if (!userToken) continue;
        const accessibleResponse = await fetch('https://api.github.com/user/installations?per_page=100', {
          headers: {
            Authorization: `Bearer ${userToken}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Braverton-GitHub-App',
          },
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
        });
        if (!accessibleResponse.ok) continue;
        const accessiblePayload = await accessibleResponse.json() as { installations?: Array<{ id?: number; account?: { id?: number; login?: string } }> };
        const accessibleInstallation = (accessiblePayload.installations || []).find(item =>
          String(item.id || '') === installationId
          && String(item.account?.id || '') === String(account.id)
          && String(item.account?.login || '').toLowerCase() === account.login!.toLowerCase()
        );
        if (accessibleInstallation) {
          installationOwnedByUser = true;
          break;
        }
      } catch {
        // A bad or expired identity credential cannot authorize an installation.
      }
    }
    if (!installationOwnedByUser) {
      return redirect(request, 'github_app_installation_not_owned', returnTo);
    }

    // Prove the installation can mint an installation token before marking it verified.
    verificationStage = 'installation_token_exchange';
    const tokenResponse = await fetch(`https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
        'User-Agent': 'Braverton-GitHub-App',
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const tokenPayload = await tokenResponse.json().catch(() => ({})) as { token?: string };
    if (!tokenResponse.ok || typeof tokenPayload.token !== 'string' || !tokenPayload.token) {
      return redirect(request, 'github_app_token_exchange_failed', returnTo);
    }

    verificationStage = 'save_integration';
    const config = {
      auth_method: 'github_app',
      installation_id: installationId,
      account_login: account.login,
      account_id: String(account.id),
      account_type: account.type || 'User',
      repository_selection: installation.repository_selection || 'selected',
    };
    const { error: saveError } = await db.from('user_integrations').upsert({
      user_id: stateRow.user_id,
      provider: 'github',
      label: stateRow.label,
      credential_ciphertext: sealConnectionConfig(config),
      status: 'verified',
      scopes: ['contents:write', 'repository_creation:write'],
      metadata: {
        auth_method: 'github_app',
        installation_id: installationId,
        installation_account_id: String(account.id),
        account_login: account.login,
        account_id: account.id,
        account_type: account.type || 'User',
        repository_selection: installation.repository_selection || 'selected',
        permissions,
      },
      last_verified_at: new Date().toISOString(),
      last_error_code: null,
    }, { onConflict: 'user_id,provider,label' });
    if (saveError) return redirect(request, 'github_app_save_failed', returnTo);

    const { data: resumeRow } = await db.from('bram_oauth_resumptions')
      .select('id,user_id,session_id,request_id,continuation')
      .eq('state_hash', stateHash).eq('user_id', stateRow.user_id)
      .eq('status', 'pending').gt('expires_at', new Date().toISOString()).maybeSingle();
    if (resumeRow) {
      await db.from('bram_oauth_resumptions').update({ status: 'verified', verified_at: new Date().toISOString() })
        .eq('id', resumeRow.id).eq('user_id', stateRow.user_id).eq('status', 'pending');
      const currentUser = await getProfile(request).catch(() => null);
      const continuation = resumeRow.continuation && typeof resumeRow.continuation === 'object'
        ? resumeRow.continuation as Record<string, unknown> : {};
      if (currentUser?.user.id === stateRow.user_id
        && typeof continuation.session_id === 'string'
        && typeof continuation.message === 'string'
        && continuation.message.length > 0) {
        try {
          const chatRequest = new NextRequest(new URL('/api/chat', request.url), {
            method: 'POST',
            headers: request.headers,
            body: JSON.stringify({
              ...continuation,
              request_id: resumeRow.request_id || undefined,
            }),
          });
          const resumed = await resumeBramChat(chatRequest);
          if (resumed.ok) {
            await db.from('bram_oauth_resumptions').update({ status: 'resumed', resumed_at: new Date().toISOString() })
              .eq('id', resumeRow.id).eq('user_id', stateRow.user_id);
            return redirect(request, 'connected_request_resumed', returnTo);
          }
          await db.from('bram_oauth_resumptions').update({ status: 'failed' })
            .eq('id', resumeRow.id).eq('user_id', stateRow.user_id);
          return redirect(request, 'connected_request_resume_failed', returnTo);
        } catch {
          await db.from('bram_oauth_resumptions').update({ status: 'failed' })
            .eq('id', resumeRow.id).eq('user_id', stateRow.user_id);
          return redirect(request, 'connected_request_resume_failed', returnTo);
        }
      }
    }
    return redirect(request, 'connected', returnTo);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : '';
    const failureCode = /private key could not be used|PEM|key/i.test(errorMessage)
      ? 'private_key_signing_failed'
      : /fetch failed|network|timed out|timeout|ECONN|ENOTFOUND/i.test(errorMessage)
        ? 'github_api_network_error'
        : 'callback_internal_error';
    console.error('[github-app] callback verification failed', {
      stage: verificationStage,
      failure_code: failureCode,
      error_type: error instanceof Error ? error.name : 'UnknownError',
    });
    return redirect(request, 'github_app_verification_failed', returnTo);
  }
}
