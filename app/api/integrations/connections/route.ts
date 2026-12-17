import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile, isPlatformOwner } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { getCustomerProviderCapabilities, isCustomerProvider, sealConnectionConfig, validateConnectionConfig } from '@/lib/integrations/customer-connections';
import { verifyProviderCredential } from '@/lib/integrations/provider-verification';

export const runtime = 'nodejs';
const safeSelect = 'id,provider,label,status,scopes,metadata,last_verified_at,last_error_code,created_at,updated_at';
const isAdmin = (profile: { role?: string | null; email?: string | null }) => isPlatformOwner(profile) || profile.role === 'support_admin';

export async function GET(request: NextRequest) {
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Sign in to view your connections.' }, { status: 401 });
  const { data, error } = await adminSupabase().from('user_integrations').select(safeSelect)
    .eq('user_id', ctx.user.id).order('created_at', { ascending: false }).limit(100);
  if (error) { console.error('[integrations] connection list query failed', { code: error.code, message: error.message }); return NextResponse.json({ error: isAdmin(ctx.profile) ? 'Connections could not be loaded. Apply the user integrations migration first.' : 'Your connections are temporarily unavailable. Please try again or contact support.' }, { status: 503 }); }
  const connections = (data || []).map(connection => ({
    ...connection,
    capabilities: isCustomerProvider(connection.provider)
      ? getCustomerProviderCapabilities(connection.provider, connection.scopes || [], connection.status === 'verified')
      : [],
  }));
  return NextResponse.json({ connections }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  const ctx = await getProfile(request);
  if (!ctx) return NextResponse.json({ error: 'Sign in to connect a service.' }, { status: 401 });
  const limited = await enforceUserRateLimit(ctx.user.id, 'customer-integration-write', 10, 60);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!isCustomerProvider(body?.provider)) return NextResponse.json({ error: 'Choose a supported provider.' }, { status: 400 });
  const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 100) : '';
  if (!label) return NextResponse.json({ error: 'A connection label is required.' }, { status: 400 });
  let config;
  try { config = validateConnectionConfig(body.provider, body.config); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid connection settings.' }, { status: 400 }); }
  let verification: { status: 'configured' | 'verified' | 'verification_failed'; message: string; code?: string; scopes?: string[] };
  try {
    const verificationConfig = { ...config };
    delete verificationConfig.scope;
    verification = await verifyProviderCredential(body.provider, verificationConfig);
  }
  catch (error) { console.error('[integrations] provider verification failed', { provider: body.provider, message: error instanceof Error ? error.message : 'unknown error' }); verification = { status: 'verification_failed', code: 'PROVIDER_UNAVAILABLE', message: 'Provider verification could not be completed. Check connectivity and retry.' }; }
  let ciphertext: string;
  try { ciphertext = sealConnectionConfig(config); }
  catch (error) { console.error('[integrations] credential encryption failed', error instanceof Error ? error.message : 'unknown error'); return NextResponse.json({ error: isAdmin(ctx.profile) ? 'Credential encryption is unavailable. Configure MCP_CREDENTIAL_ENCRYPTION_KEY before saving customer credentials.' : 'Connection setup is temporarily unavailable. Contact support to enable this service.' }, { status: 503 }); }
  const { data, error } = await adminSupabase().from('user_integrations').upsert({
    user_id: ctx.user.id, provider: body.provider, label, credential_ciphertext: ciphertext,
    status: verification.status, scopes: verification.scopes || [],
    metadata: {}, last_verified_at: verification.status === 'verified' ? new Date().toISOString() : null,
    last_error_code: verification.code || null,
  }, { onConflict: 'user_id,provider,label' }).select(safeSelect).single();
  if (error) {
    console.error('[integrations] connection persistence failed', { code: error.code, message: error.message });
    if (error.code === '23505') return NextResponse.json({ error: 'A connection with this provider and label already exists.' }, { status: 409 });
    return NextResponse.json({ error: isAdmin(ctx.profile) ? 'Connection could not be saved. Confirm the user integrations migration is applied.' : 'Your connection could not be saved right now. Please try again or contact support.' }, { status: 503 });
  }
  return NextResponse.json({
    connection: {
      ...data,
      capabilities: getCustomerProviderCapabilities(body.provider, verification.scopes || [], verification.status === 'verified'),
    },
    verification: { status: verification.status, message: verification.message },
  }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
