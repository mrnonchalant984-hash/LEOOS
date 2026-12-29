'use client';
import { useState } from 'react';
import { CheckCircle2, CircleAlert, Github, Globe2, Database, RefreshCw, Rocket } from 'lucide-react';

export type IntegrationProviderState = {
  provider: 'github' | 'vercel' | 'supabase'; status: 'connected' | 'missing' | 'needs_attention';
  connected: boolean; accountName: string | null; source: 'customer_account' | 'braverton_managed' | null;
  required: boolean; connectAction: 'github_app' | 'vercel_oauth' | 'supabase_credentials';
};
export type IntegrationCardData = {
  checkedAt: string; project: { id: string; name: string } | null;
  providers: IntegrationProviderState[]; needsConnectionCard: boolean; canDeploy: boolean;
  deploymentResult?: { status: 'deployed'; liveUrl: string };
};

export function IntegrationDeploymentCard({ data, onUpdate, onDeploy }: {
  data: IntegrationCardData; onUpdate: (next: IntegrationCardData | null) => void; onDeploy: () => void;
}) {
  const [busy, setBusy] = useState(''); const [supabaseOpen, setSupabaseOpen] = useState(false);
  const [projectUrl, setProjectUrl] = useState(''); const [accessToken, setAccessToken] = useState('');
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const providers = ['github', 'vercel', 'supabase'] as const;
  const icons = { github: Github, vercel: Globe2, supabase: Database };
  const labels = { github: 'GitHub', vercel: 'Vercel', supabase: 'Supabase' };
  const providerState = (provider: typeof providers[number]) => data.providers.find(item => item.provider === provider);
  async function refresh() {
    setBusy('refresh'); setError('');
    try {
      const response = await fetch(`/api/integrations/chat-status${data.project?.id ? `?project_id=${encodeURIComponent(data.project.id)}` : ''}`, { cache: 'no-store' });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Provider status could not be verified.');
      onUpdate({ ...(body as IntegrationCardData), needsConnectionCard: true, ...(data.deploymentResult ? { deploymentResult: data.deploymentResult } : {}) });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Provider status could not be verified.'); }
    finally { setBusy(''); }
  }
  async function startOAuth(provider: 'github' | 'vercel') {
    setBusy(provider); setError(''); setNotice('');
    try {
      const endpoint = provider === 'github' ? '/api/integrations/github-app/start' : '/api/integrations/oauth/start';
      const body = provider === 'github' ? { label: 'Braverton GitHub App', return_to: '/app' } : { provider: 'vercel', label: 'My Vercel', return_to: '/app' };
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok || typeof result.authorizationUrl !== 'string') throw new Error(result.error || `${labels[provider]} connection could not be started.`);
      window.location.assign(result.authorizationUrl);
    } catch (cause) { setError(cause instanceof Error ? cause.message : `${labels[provider]} connection could not be started.`); setBusy(''); }
  }
  async function saveSupabase() {
    setBusy('supabase'); setError(''); setNotice('');
    try {
      const response = await fetch('/api/integrations/connections', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'supabase', label: 'My Supabase', config: { project_url: projectUrl, access_token: accessToken } }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Supabase connection could not be saved.');
      setAccessToken(''); setNotice(result.verification?.status === 'verified' ? 'Supabase account verified.' : 'Supabase credential saved, but verification did not pass.');
      setSupabaseOpen(false); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Supabase connection could not be saved.'); }
    finally { setBusy(''); }
  }
  return <section className="mt-4 w-full max-w-2xl overflow-hidden rounded-2xl border border-sky-400/20 bg-[#0b111b] text-zinc-100 shadow-xl" aria-label="Integration and deployment status">
    <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3"><div><p className="text-xs font-semibold tracking-wide text-sky-200">INTEGRATION &amp; DEPLOYMENT</p><p className="mt-1 text-[11px] text-zinc-500">{data.project ? `Project · ${data.project.name}` : 'Verified account connections'}</p></div><button type="button" onClick={() => void refresh()} disabled={busy !== ''} className="rounded-lg border border-white/10 p-2 text-zinc-400 hover:bg-white/5 disabled:opacity-50" aria-label="Refresh provider status"><RefreshCw size={14} className={busy === 'refresh' ? 'animate-spin' : ''}/></button></div>
    <div className="grid gap-2 p-3 sm:grid-cols-3">{providers.map(provider => { const state = providerState(provider); const Icon = icons[provider]; const connected = state?.connected === true; return <div key={provider} className="rounded-xl border border-white/10 bg-white/[.025] p-3"><div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-xs font-semibold"><Icon size={15}/>{labels[provider]}</span>{connected ? <CheckCircle2 size={15} className="text-emerald-400"/> : <CircleAlert size={15} className="text-amber-300"/>}</div><p className={`mt-2 text-[11px] ${connected ? 'text-emerald-300' : 'text-amber-200'}`}>{connected ? 'Connected' : state?.status === 'needs_attention' ? 'Needs attention' : 'Not connected'}</p>{connected && state?.accountName && <p className="mt-1 truncate text-[10px] text-zinc-500" title={state.accountName}>{state.accountName}</p>}{connected && state?.source === 'braverton_managed' && <p className="mt-1 text-[10px] text-zinc-600">Managed by Braverton</p>}
    {!connected && provider === 'github' && <button type="button" disabled={busy !== ''} onClick={() => void startOAuth('github')} className="mt-3 w-full rounded-lg border border-white/10 px-2 py-2 text-[11px] font-medium hover:bg-white/5 disabled:opacity-50">{busy === provider ? 'Connecting…' : 'Connect GitHub'}</button>}
    {!connected && provider === 'vercel' && <button type="button" disabled={busy !== ''} onClick={() => void startOAuth('vercel')} className="mt-3 w-full rounded-lg border border-white/10 px-2 py-2 text-[11px] font-medium hover:bg-white/5 disabled:opacity-50">{busy === provider ? 'Connecting…' : 'Connect Vercel'}</button>}
    {!connected && provider === 'supabase' && <button type="button" disabled={busy !== ''} onClick={() => setSupabaseOpen(value => !value)} className="mt-3 w-full rounded-lg border border-white/10 px-2 py-2 text-[11px] font-medium hover:bg-white/5">{supabaseOpen ? 'Close form' : 'Connect Supabase'}</button>}
    {provider === 'supabase' && !connected && supabaseOpen && <div className="mt-3 space-y-2"><input value={projectUrl} onChange={event => setProjectUrl(event.target.value)} placeholder="https://your-project.supabase.co" aria-label="Supabase project URL" className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-[11px] outline-none focus:border-sky-400/50"/><input value={accessToken} onChange={event => setAccessToken(event.target.value)} type="password" autoComplete="off" placeholder="Supabase Management API token" aria-label="Supabase Management API token" className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-[11px] outline-none focus:border-sky-400/50"/><p className="text-[10px] leading-4 text-zinc-500">Use a Supabase Management API token. Do not paste a service-role key here.</p><button type="button" onClick={() => void saveSupabase()} disabled={busy !== '' || !projectUrl.trim() || !accessToken.trim()} className="w-full rounded-lg bg-sky-500/15 px-2 py-2 text-[11px] font-semibold text-sky-200 disabled:opacity-40">{busy === 'supabase' ? 'Verifying…' : 'Save & verify Supabase'}</button></div>}
    </div>; })}</div>
    {error && <p role="alert" className="mx-3 mb-2 rounded-lg border border-red-400/20 bg-red-400/5 p-2 text-[11px] text-red-200">{error}</p>}{notice && <p role="status" className="mx-3 mb-2 rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-2 text-[11px] text-emerald-200">{notice}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3"><span className="text-[10px] text-zinc-500">{data.canDeploy ? 'GitHub and Vercel are verified.' : 'Connect the required deployment providers to enable deployment.'}</span><button type="button" disabled={!data.canDeploy || !data.project?.id || busy !== ''} onClick={onDeploy} className="inline-flex items-center gap-2 rounded-lg bg-sky-400 px-3 py-2 text-xs font-semibold text-slate-950 border border-transparent disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/50 disabled:border-white/10"><Rocket size={13}/> Deploy Now</button></div>
    {data.deploymentResult?.status === 'deployed' && /^https:\/\//i.test(data.deploymentResult.liveUrl) && <div className="border-t border-emerald-400/15 bg-emerald-400/[.04] px-4 py-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">Deployment verified</p><a href={data.deploymentResult.liveUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full break-all text-xs text-emerald-200 underline underline-offset-2">Open live site</a></div>}
    <div className="px-4 pb-3 text-[10px] text-zinc-600">Status last checked {new Date(data.checkedAt).toLocaleString()}</div>
  </section>;
}
