'use client';

import { useEffect, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getPlanDisplayName } from '@/lib/pricing';

type BillingData = {
  builderSubscription: any;
  apiSubscription: any;
  payments: Array<{ product: string; plan: string; currency: string; amountMinor: number; status: string; date: string; period: string | null; reference: string }>;
};

function money(currency: string, minor: number) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'NGN' }).format(Number(minor || 0) / 100);
  } catch {
    return (currency || 'NGN') + ' ' + (Number(minor || 0) / 100).toFixed(2);
  }
}

export default function AccountPage() {
  const router = useRouter();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const [email, setEmail] = useState('');
  const [billing, setBilling] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(Boolean(url && key));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!url || !key) return;
    let active = true;
    const supabase = createBrowserClient(url, key);
    void (async () => {
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !data.user) { setLoading(false); return; }
      setEmail(data.user.email || '');
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }
      const response = await fetch('/api/account/billing/overview', {
        headers: { Authorization: 'Bearer ' + session.access_token },
        cache: 'no-store',
      });
      const result = await response.json().catch(() => null);
      if (!active) return;
      if (!response.ok) throw new Error(result?.error || 'Billing records could not be loaded.');
      setBilling(result);
      setLoading(false);
    })().catch(e => {
      if (active) {
        setError(e instanceof Error ? e.message : 'Billing records could not be loaded.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [key, url]);

  async function logout() {
    if (!url || !key) return;
    const supabase = createBrowserClient(url, key);
    await supabase.auth.signOut();
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/');
  }

  if (loading) return <main className="mx-auto max-w-5xl px-4 py-16"><p className="text-zinc-400">Loading your account…</p></main>;

  return <main className="mx-auto max-w-5xl px-4 py-16">
    <h1 className="text-4xl font-black">Your Braverton account</h1>
    <p className="mt-2 text-zinc-400">{email || 'You are browsing as a guest.'}</p>
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-400/30 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
    {email ? <div className="mt-8 rounded-3xl border border-zinc-800 bg-zinc-950 p-6">
      <h2 className="text-xl font-bold">Your Braverton products</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 p-4">
          <p className="text-xs uppercase tracking-wider text-zinc-500">Website and software builder</p>
          <h3 className="mt-2 text-lg font-bold">Braverton Builder</h3>
          <p className="mt-2 text-sm text-zinc-400">{billing?.builderSubscription ? getPlanDisplayName(billing.builderSubscription.plan) + ' · ' + billing.builderSubscription.status + (billing.builderSubscription.ends_at || billing.builderSubscription.current_period_end ? ' · access through ' + new Date(billing.builderSubscription.ends_at || billing.builderSubscription.current_period_end).toLocaleDateString() : '') : 'No paid Builder subscription. Free Braverton features remain available.'}</p>
          <Link href="/pricing" className="mt-4 inline-block text-sm font-semibold text-yellow-300 underline">View Builder plans</Link>
        </div>
        <div className="rounded-2xl border border-zinc-800 p-4">
          <p className="text-xs uppercase tracking-wider text-zinc-500">Developer platform</p>
          <h3 className="mt-2 text-lg font-bold">Braverton API</h3>
          <p className="mt-2 text-sm text-zinc-400">{billing?.apiSubscription ? billing.apiSubscription.plan_key + ' · ' + billing.apiSubscription.status + ' · ' + Number(billing.apiSubscription.credits_remaining || 0).toLocaleString() + ' credits remaining' : 'No Developer API plan recorded.'}</p>
          <Link href="/developers" className="mt-4 inline-block text-sm font-semibold text-yellow-300 underline">Developer API and plans</Link>
        </div>
      </div>
      <div className="mt-6">
        <h3 className="font-semibold">Recent payments</h3>
        {billing?.payments?.length ? <div className="mt-2 divide-y divide-zinc-800">{billing.payments.map((payment,index)=><div key={payment.reference || index} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
          <div><p className="font-medium">{payment.product} · {payment.plan}</p><p className="text-xs text-zinc-500">{new Date(payment.date).toLocaleDateString()} · {payment.period || 'API plan'}</p></div>
          <div className="text-right"><p className="font-semibold">{money(payment.currency, payment.amountMinor)}</p><p className="text-xs text-zinc-500">{payment.status}</p></div>
        </div>)}</div> : <p className="mt-2 text-sm text-zinc-500">No payment transactions are recorded for this account.</p>}
      </div>
      <p className="mt-5 text-sm text-zinc-500">Braverton Builder and Developer API share your account identity. Each product retains its own plan, usage and payment records.</p>
      <p className="mt-4 text-sm text-green-400">✓ Your login session is remembered on this device when you close and reopen the site.</p>
      <div className="mt-5 flex flex-wrap gap-3"><Link href="/dashboard" className="rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">Open dashboard</Link><Link href="/pricing" className="rounded-xl border border-zinc-700 px-5 py-3 font-bold">View plans</Link><button onClick={logout} className="rounded-xl border border-zinc-700 px-5 py-3 font-bold">Log out</button></div>
    </div> : <div className="mt-8 max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6"><h2 className="text-xl font-bold">Sign in to view your account</h2><p className="mt-2 text-sm text-zinc-400">Your billing history, subscriptions and account settings are available after sign-in.</p><Link href="/auth?next=%2Faccount" className="mt-5 inline-flex rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">Sign in to continue</Link></div>}
  </main>;
}
