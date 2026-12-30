'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@supabase/ssr';
import { useSearchParams } from 'next/navigation';

type Renewal = { hosting_id: string; token: string; project_id: string; project_name: string; domain: string | null; ends_at: string; monthly_price_ngn: number };

export default function HostingRenewalPage() {
  return <Suspense fallback={<main className="min-h-screen bg-zinc-950 px-5 py-16 text-white" /> }><HostingRenewalContent /></Suspense>;
}

function HostingRenewalContent() {
  const params = useSearchParams();
  const directHostingId = params.get('hosting_id') || '';
  const directToken = params.get('token') || '';
  const [authenticated, setAuthenticated] = useState<boolean | null>(directHostingId && directToken ? true : null);
  const [renewals, setRenewals] = useState<Renewal[]>([]);
  const [loading, setLoading] = useState(!directHostingId);
  const [activeRenewal, setActiveRenewal] = useState<Renewal | null>(directHostingId && directToken ? {
    hosting_id: directHostingId, token: directToken, project_id: '', project_name: 'Your hosted website',
    domain: null, ends_at: '', monthly_price_ngn: 5000,
  } : null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    if (directHostingId && directToken) { setLoading(false); return; }
    let active = true;
    (async () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) { if (active) { setAuthenticated(false); setLoading(false); } return; }
      const supabase = createBrowserClient(url, key);
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;
      if (!session) { setAuthenticated(false); setLoading(false); return; }
      setAuthenticated(true);
      const response = await fetch('/api/hosting/eligible', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Eligible hosting renewals could not be loaded.');
      if (active) setRenewals(Array.isArray(data.renewals) ? data.renewals : []);
    })().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Hosting renewals could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [directHostingId, directToken]);

  async function renew(item: Renewal) {
    setBusyId(item.hosting_id); setError('');
    try {
      const response = await fetch('/api/hosting/renew', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hosting_id: item.hosting_id, token: item.token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.authorization_url) throw new Error(data.error || 'Unable to start hosting renewal.');
      window.location.assign(data.authorization_url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to start hosting renewal.');
      setBusyId('');
    }
  }

  return <main className="min-h-screen bg-zinc-950 px-5 py-16 text-white">
    <section className="mx-auto max-w-3xl">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-yellow-300">BRAVERTON HOSTING</p>
      <h1 className="mt-3 text-3xl font-black sm:text-4xl">Hosting renewal</h1>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-400">Eligible Free and Standard project hosting renews for ₦5,000 per month after the 90-day trial. Renewal is a separate payment and is never charged automatically.</p>
      {error && <p role="alert" className="mt-5 rounded-xl border border-red-400/20 bg-red-950/30 p-4 text-sm text-red-200">{error}</p>}
      {loading ? <p className="mt-8 text-sm text-zinc-400">Loading eligible projects…</p>
        : authenticated === false ? <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.03] p-7 text-center"><h2 className="text-xl font-semibold">Sign in to manage and renew hosting</h2><p className="mt-2 text-sm text-zinc-400">Your eligible hosted projects are linked to your Braverton account.</p><Link href="/auth?next=%2Fpayment%2Fhosting-renewal" className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 font-bold text-zinc-950">Sign in to continue</Link></div>
        : activeRenewal ? <article className="mt-8 rounded-2xl border border-white/10 bg-white/[.03] p-6"><h2 className="text-lg font-semibold">{activeRenewal.project_name}</h2><p className="mt-2 text-sm text-zinc-400">Hosting renewal · ₦5,000 / month</p><button onClick={() => void renew(activeRenewal!)} disabled={busyId === activeRenewal.hosting_id} className="mt-5 w-full rounded-xl bg-white px-5 py-3 font-semibold text-zinc-950 disabled:opacity-50">{busyId === activeRenewal.hosting_id ? 'Opening secure payment…' : 'Renew hosting'}</button></article>
        : renewals.length ? <div className="mt-8 space-y-4">{renewals.map(item => <article key={item.hosting_id} className="rounded-2xl border border-white/10 bg-white/[.03] p-6"><h2 className="text-lg font-semibold">{item.project_name}</h2>{item.domain && <p className="mt-1 break-all text-xs text-zinc-500">{item.domain}</p>}<p className="mt-3 text-sm text-zinc-400">₦5,000 / month · Hosting expired {item.ends_at ? new Date(item.ends_at).toLocaleDateString() : ''}</p><button onClick={() => void renew(item)} disabled={busyId === item.hosting_id} className="mt-5 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-zinc-950 disabled:opacity-50">{busyId === item.hosting_id ? 'Opening secure payment…' : 'Renew hosting'}</button></article>)}</div>
        : <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.03] p-7"><h2 className="text-lg font-semibold">No hosting renewals due</h2><p className="mt-2 text-sm text-zinc-400">There are no expired Free or Standard hosting trials associated with this account.</p><Link href="/app?intent=projects" className="mt-5 inline-flex rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold">View projects</Link></div>}
    </section>
  </main>;
}
